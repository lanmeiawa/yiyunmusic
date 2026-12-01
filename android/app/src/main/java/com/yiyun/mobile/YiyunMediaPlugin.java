package com.yiyun.mobile;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Build;
import android.support.v4.media.MediaMetadataCompat;
import android.support.v4.media.session.MediaSessionCompat;
import android.support.v4.media.session.PlaybackStateCompat;

import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;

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
 * 安卓原生媒体会话（MediaSession）。
 *
 * 按平台文档做了这几件事：
 *  1. MediaSessionCompat + 正确的 PlaybackState（播放状态 / 位置 / 速度 / 可执行动作）
 *  2. 媒体通知（MediaStyle，绑定同一个 session token）—— Android 13+ 的媒体控制中心、
 *     ColorOS 媒体卡、锁屏都从这里取信息
 *  3. 通知栏按钮走广播 → session.transportControls，避免点一下只回到 App
 *  4. MediaMetadata 里写入 ColorOS 识别的 lyricInfo（OPPO 锁屏歌词/媒体卡读取的字段）
 *  5. 播放时启动 mediaPlayback 前台服务（Android 14 起媒体应用的硬性要求）
 */
@CapacitorPlugin(name = "YiyunMedia")
public class YiyunMediaPlugin extends Plugin {

    private static final int REQ_NOTIFICATION = 0x2101;

    private MediaSessionCompat session;
    private final ExecutorService pool = Executors.newSingleThreadExecutor();
    private String artworkUrl = "";
    private int generation = 1;
    private String lastTitle = "";
    private String lastArtist = "";
    private String lastAlbum = "";
    private String lastLyricInfo = "";
    private double lastDuration = 0;
    private double lastPosition = 0;
    private boolean lastPlaying = false;
    private String lastMediaId = "";

    @Override
    public void load() {
        try {
            Context ctx = getContext();
            session = new MediaSessionCompat(ctx, "yiyunmusic");
            session.setFlags(MediaSessionCompat.FLAG_HANDLES_MEDIA_BUTTONS
                    | MediaSessionCompat.FLAG_HANDLES_TRANSPORT_CONTROLS);
            session.setSessionActivity(MediaNotify.contentIntent(ctx));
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
            MediaNotify.session = session;
            createChannel();
            ensureNotificationPermission();
        } catch (Throwable ignored) {
        }
    }

    private void ensureNotificationPermission() {
        try {
            if (Build.VERSION.SDK_INT >= 33
                    && ContextCompat.checkSelfPermission(getContext(), "android.permission.POST_NOTIFICATIONS")
                    != PackageManager.PERMISSION_GRANTED) {
                getActivity().requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, REQ_NOTIFICATION);
            }
        } catch (Throwable ignored) {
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
                    MediaNotify.CHANNEL_ID, "播放控制", NotificationManager.IMPORTANCE_LOW);
            ch.setShowBadge(false);
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            ch.setSound(null, null);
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
            String lyricInfo = call.getString("lyricInfo", "");
            String mediaId = call.getString("mediaId", "");
            double duration = call.getDouble("duration", 0.0);
            double position = call.getDouble("position", 0.0);
            boolean playing = call.getBoolean("playing", false);

            // 真换曲才递增代次，同曲补信息不递增（ColorOS 用它判断歌词是否过期）
            if (mediaId != null && !mediaId.isEmpty() && !mediaId.equals(lastMediaId)) {
                if (!lastMediaId.isEmpty()) generation++;
                lastMediaId = mediaId;
            }

            lastTitle = title;
            lastArtist = artist;
            lastAlbum = album;
            lastDuration = duration;
            lastPosition = position;
            lastPlaying = playing;
            if (lyricInfo != null && !lyricInfo.isEmpty()) lastLyricInfo = lyricInfo;

            MediaMetadataCompat.Builder md = new MediaMetadataCompat.Builder()
                    .putString(MediaMetadataCompat.METADATA_KEY_MEDIA_ID, lastMediaId)
                    .putString(MediaMetadataCompat.METADATA_KEY_TITLE, title)
                    .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, artist)
                    .putString(MediaMetadataCompat.METADATA_KEY_ALBUM, album)
                    .putString(MediaMetadataCompat.METADATA_KEY_DISPLAY_TITLE, title)
                    .putString(MediaMetadataCompat.METADATA_KEY_DISPLAY_SUBTITLE, artist)
                    .putLong(MediaMetadataCompat.METADATA_KEY_DURATION, (long) (duration * 1000));
            if (!cover.isEmpty()) {
                md.putString(MediaMetadataCompat.METADATA_KEY_ALBUM_ART_URI, cover);
                md.putString(MediaMetadataCompat.METADATA_KEY_ART_URI, cover);
            }
            if (MediaNotify.artwork != null) {
                md.putBitmap(MediaMetadataCompat.METADATA_KEY_ALBUM_ART, MediaNotify.artwork);
                md.putBitmap(MediaMetadataCompat.METADATA_KEY_ART, MediaNotify.artwork);
            }
            // OPPO ColorOS 锁屏歌词 / 媒体卡读取的自定义字段
            if (!lastLyricInfo.isEmpty()) {
                md.putString("lyricInfo", lastLyricInfo);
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

            // 通知 + 前台服务
            MediaNotify.title = title;
            MediaNotify.artist = artist;
            MediaNotify.playing = playing;
            MediaNotify.artwork = artworkFromCache(cover);

            Notification n = MediaNotify.build(getContext());
            NotificationManagerCompat.from(getContext()).notify(MediaNotify.NOTIFICATION_ID, n);

            if (playing) startForegroundService();
            else stopForegroundServiceIfPaused();

            if (!cover.isEmpty() && !cover.equals(artworkUrl)) {
                artworkUrl = cover;
                loadArtwork(cover);
            }
            call.resolve();
        } catch (Throwable t) {
            call.reject("media update failed: " + t.getMessage());
        }
    }

    private Bitmap artworkFromCache(String cover) {
        return cover != null && cover.equals(artworkUrl) ? MediaNotify.artwork : MediaNotify.artwork;
    }

    private void startForegroundService() {
        try {
            Intent i = new Intent(getContext(), YiyunMediaService.class);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                getContext().startForegroundService(i);
            } else {
                getContext().startService(i);
            }
        } catch (Throwable ignored) {
        }
    }

    private void stopForegroundServiceIfPaused() {
        try {
            getContext().stopService(new Intent(getContext(), YiyunMediaService.class));
        } catch (Throwable ignored) {
        }
    }

    @PluginMethod
    public void clear(PluginCall call) {
        try {
            stopForegroundServiceIfPaused();
            if (session != null) {
                session.setActive(false);
                session.release();
                session = null;
                MediaNotify.session = null;
            }
            NotificationManagerCompat.from(getContext()).cancel(MediaNotify.NOTIFICATION_ID);
            call.resolve();
        } catch (Throwable t) {
            call.reject(t.getMessage());
        }
    }

    private void loadArtwork(final String url) {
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
                        MediaNotify.artwork = bmp;
                        MediaMetadataCompat.Builder md = new MediaMetadataCompat.Builder()
                                .putString(MediaMetadataCompat.METADATA_KEY_MEDIA_ID, lastMediaId)
                                .putString(MediaMetadataCompat.METADATA_KEY_TITLE, lastTitle)
                                .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, lastArtist)
                                .putString(MediaMetadataCompat.METADATA_KEY_ALBUM, lastAlbum)
                                .putString(MediaMetadataCompat.METADATA_KEY_ALBUM_ART_URI, url)
                                .putLong(MediaMetadataCompat.METADATA_KEY_DURATION, (long) (lastDuration * 1000))
                                .putBitmap(MediaMetadataCompat.METADATA_KEY_ALBUM_ART, bmp)
                                .putBitmap(MediaMetadataCompat.METADATA_KEY_ART, bmp);
                        if (!lastLyricInfo.isEmpty()) md.putString("lyricInfo", lastLyricInfo);
                        if (session != null) session.setMetadata(md.build());
                        NotificationManagerCompat.from(getContext())
                                .notify(MediaNotify.NOTIFICATION_ID, MediaNotify.build(getContext()));
                    }
                } catch (Throwable ignored) {
                }
            }
        });
    }

    /** 通知栏按钮的广播入口 */
    public static class MediaActionReceiver extends BroadcastReceiver {
        @Override
        public void onReceive(Context context, Intent intent) {
            MediaSessionCompat s = MediaNotify.session;
            if (s == null || intent == null) return;
            String a = intent.getAction();
            if (a == null) return;
            switch (a) {
                case "com.yiyun.mobile.TOGGLE":
                    if (MediaNotify.playing) s.getController().getTransportControls().pause();
                    else s.getController().getTransportControls().play();
                    break;
                case "com.yiyun.mobile.PREV":
                    s.getController().getTransportControls().skipToPrevious();
                    break;
                case "com.yiyun.mobile.NEXT":
                    s.getController().getTransportControls().skipToNext();
                    break;
                case "com.yiyun.mobile.STOP":
                    s.getController().getTransportControls().stop();
                    break;
                default:
                    break;
            }
        }
    }
}
