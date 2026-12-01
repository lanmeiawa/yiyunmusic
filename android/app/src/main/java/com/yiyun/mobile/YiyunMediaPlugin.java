package com.yiyun.mobile;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Build;
import android.support.v4.media.MediaMetadataCompat;
import android.support.v4.media.session.MediaSessionCompat;
import android.support.v4.media.session.PlaybackStateCompat;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.media.app.NotificationCompat.MediaStyle;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * 安卓原生媒体会话：
 *  - MediaSessionCompat 让系统「媒体控制」认识当前播放内容（锁屏、通知栏、控制中心）
 *  - 厂商的灵动岛 / 流体云读的就是这套会话 + 媒体通知
 *  - 只负责元数据与远程控制，解码仍在 WebView（避免引入 ExoPlayer 增大体积）
 */
@CapacitorPlugin(name = "YiyunMedia")
public class YiyunMediaPlugin extends Plugin {

    private static final String CHANNEL_ID = "yiyun_playback";
    private static final int NOTIFICATION_ID = 0x1001;

    private MediaSessionCompat session;
    private final ExecutorService pool = Executors.newSingleThreadExecutor();
    private Bitmap artwork;
    private String artworkUrl = "";
    private String lastTitle = "";
    private String lastArtist = "";

    @Override
    public void load() {
        try {
            Context ctx = getContext();
            session = new MediaSessionCompat(ctx, "yiyunmusic");
            session.setCallback(new MediaSessionCompat.Callback() {
                @Override
                public void onPlay() {
                    emit("play");
                }

                @Override
                public void onPause() {
                    emit("pause");
                }

                @Override
                public void onSkipToNext() {
                    emit("next");
                }

                @Override
                public void onSkipToPrevious() {
                    emit("prev");
                }

                @Override
                public void onStop() {
                    emit("stop");
                }

                @Override
                public void onSeekTo(long pos) {
                    JSObject o = new JSObject();
                    o.put("action", "seek");
                    o.put("position", pos / 1000.0);
                    notifyListeners("mediaAction", o);
                }
            });
            session.setActive(true);
            createChannel();
        } catch (Throwable ignored) {
            // 任何异常都不能影响播放
        }
    }

    private void emit(String action) {
        JSObject o = new JSObject();
        o.put("action", action);
        notifyListeners("mediaAction", o);
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(
                    CHANNEL_ID, "播放控制", NotificationManager.IMPORTANCE_LOW);
            ch.setShowBadge(false);
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            NotificationManager nm = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.createNotificationChannel(ch);
        }
    }

    @PluginMethod
    public void update(PluginCall call) {
        try {
            String title = call.getString("title", "");
            String artist = call.getString("artist", "");
            String album = call.getString("album", "");
            String cover = call.getString("cover", "");
            double duration = call.getDouble("duration", 0.0);
            double position = call.getDouble("position", 0.0);
            boolean playing = call.getBoolean("playing", false);

            lastTitle = title;
            lastArtist = artist;

            MediaMetadataCompat.Builder md = new MediaMetadataCompat.Builder()
                    .putString(MediaMetadataCompat.METADATA_KEY_TITLE, title)
                    .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, artist)
                    .putString(MediaMetadataCompat.METADATA_KEY_ALBUM, album)
                    .putLong(MediaMetadataCompat.METADATA_KEY_DURATION, (long) (duration * 1000));
            if (artwork != null) {
                md.putBitmap(MediaMetadataCompat.METADATA_KEY_ALBUM_ART, artwork);
            }
            if (session != null) session.setMetadata(md.build());

            PlaybackStateCompat.Builder pb = new PlaybackStateCompat.Builder()
                    .setActions(PlaybackStateCompat.ACTION_PLAY
                            | PlaybackStateCompat.ACTION_PAUSE
                            | PlaybackStateCompat.ACTION_PLAY_PAUSE
                            | PlaybackStateCompat.ACTION_SKIP_TO_NEXT
                            | PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS
                            | PlaybackStateCompat.ACTION_SEEK_TO)
                    .setState(playing ? PlaybackStateCompat.STATE_PLAYING : PlaybackStateCompat.STATE_PAUSED,
                            (long) (position * 1000), 1f);
            if (session != null) session.setPlaybackState(pb.build());

            showNotification(title, artist, playing);

            if (!cover.isEmpty() && !cover.equals(artworkUrl)) {
                artworkUrl = cover;
                loadArtwork(cover, duration, position, playing);
            }
            call.resolve();
        } catch (Throwable t) {
            call.reject("media update failed: " + t.getMessage());
        }
    }

    @PluginMethod
    public void clear(PluginCall call) {
        try {
            if (session != null) {
                session.setActive(false);
                session.release();
                session = null;
            }
            NotificationManagerCompat.from(getContext()).cancel(NOTIFICATION_ID);
            call.resolve();
        } catch (Throwable t) {
            call.reject(t.getMessage());
        }
    }

    private PendingIntent contentIntent() {
        Context ctx = getContext();
        Intent intent = new Intent(ctx, MainActivity.class);
        intent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                : PendingIntent.FLAG_UPDATE_CURRENT;
        return PendingIntent.getActivity(ctx, 0, intent, flags);
    }

    private void showNotification(String title, String artist, boolean playing) {
        try {
            Context ctx = getContext();
            NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CHANNEL_ID)
                    .setSmallIcon(android.R.drawable.ic_media_play)
                    .setContentTitle(title)
                    .setContentText(artist)
                    .setContentIntent(contentIntent())
                    .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                    .setOnlyAlertOnce(true)
                    .setShowWhen(false)
                    .addAction(new NotificationCompat.Action(
                            playing ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play,
                            playing ? "暂停" : "播放",
                            playIntent()));
            if (artwork != null) b.setLargeIcon(artwork);

            MediaStyle style = new MediaStyle().setShowActionsInCompactView(0);
            if (session != null) style.setMediaSession(session.getSessionToken());
            b.setStyle(style);

            NotificationManagerCompat.from(ctx).notify(NOTIFICATION_ID, b.build());
        } catch (Throwable ignored) {
        }
    }

    /** 通知栏上的播放/暂停按钮：等同唤醒 App 里的同一操作 */
    private PendingIntent playIntent() {
        Context ctx = getContext();
        Intent intent = new Intent(ctx, MainActivity.class);
        intent.setAction("com.yiyun.mobile.TOGGLE");
        int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                : PendingIntent.FLAG_UPDATE_CURRENT;
        return PendingIntent.getActivity(ctx, 1, intent, flags);
    }

    private void loadArtwork(final String url, final double duration, final double position, final boolean playing) {
        pool.execute(new Runnable() {
            @Override
            public void run() {
                try {
                    HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
                    conn.setConnectTimeout(8000);
                    conn.setReadTimeout(8000);
                    conn.setDoInput(true);
                    conn.connect();
                    InputStream in = conn.getInputStream();
                    Bitmap bmp = BitmapFactory.decodeStream(in);
                    in.close();
                    if (bmp != null) {
                        artwork = bmp;
                        MediaMetadataCompat.Builder md = new MediaMetadataCompat.Builder()
                                .putString(MediaMetadataCompat.METADATA_KEY_TITLE, lastTitle)
                                .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, lastArtist)
                                .putLong(MediaMetadataCompat.METADATA_KEY_DURATION, (long) (duration * 1000))
                                .putBitmap(MediaMetadataCompat.METADATA_KEY_ALBUM_ART, bmp);
                        if (session != null) session.setMetadata(md.build());
                        showNotification(lastTitle, lastArtist, playing);
                    }
                } catch (Throwable ignored) {
                }
            }
        });
    }
}
