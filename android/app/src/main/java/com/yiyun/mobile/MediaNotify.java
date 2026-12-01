package com.yiyun.mobile;

import android.app.Notification;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.os.Build;
import android.support.v4.media.session.MediaSessionCompat;
import android.support.v4.media.session.PlaybackStateCompat;

import androidx.core.app.NotificationCompat;

import androidx.media.app.NotificationCompat.MediaStyle;

/**
 * 媒体通知构建器：插件与前台服务共用，保证两边指向同一个通知与同一个 MediaSession。
 */
public final class MediaNotify {

    public static final int NOTIFICATION_ID = 0x1001;
    public static final String CHANNEL_ID = "yiyun_playback";

    static final String ACTION_TOGGLE = "com.yiyun.mobile.TOGGLE";
    static final String ACTION_PLAY = "com.yiyun.mobile.PLAY";
    static final String ACTION_PAUSE = "com.yiyun.mobile.PAUSE";
    static final String ACTION_NEXT = "com.yiyun.mobile.NEXT";
    static final String ACTION_PREV = "com.yiyun.mobile.PREV";
    static final String ACTION_STOP = "com.yiyun.mobile.STOP";

    /** 由插件在 load() 时写入，供 MediaStyle 绑定 */
    static MediaSessionCompat session;

    /** 当前展示内容，供前台服务重建通知 */
    static String title = "";
    static String artist = "";
    static boolean playing = false;
    static Bitmap artwork;

    private MediaNotify() {
    }

    static PendingIntent contentIntent(Context ctx) {
        Intent intent = new Intent(ctx, MainActivity.class);
        intent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                : PendingIntent.FLAG_UPDATE_CURRENT;
        return PendingIntent.getActivity(ctx, 0, intent, flags);
    }

    static PendingIntent toggleIntent(Context ctx) {
        return actionIntent(ctx, ACTION_TOGGLE, 1);
    }

    /**
     * 通知栏/系统媒体卡的按钮统一用 MediaButtonReceiver 生成，
     * 事件会转给当前活跃的 MediaSession（也就是我们的 session），
     * 再经 Callback 回传给 JS 执行真正的播放控制。
     */
    /**
     * 通知栏/锁屏按钮 → 显式广播到 MediaActionReceiver → transportControls → 回传 JS。
     * 不走 MediaButtonReceiver（它依赖 MediaBrowserService，本项目没有）。
     */
    static PendingIntent actionIntent(Context ctx, String action, int code) {
        Intent intent = new Intent(ctx, MediaActionReceiver.class);
        intent.setAction(action);
        intent.setPackage(ctx.getPackageName());
        int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                : PendingIntent.FLAG_UPDATE_CURRENT;
        return PendingIntent.getBroadcast(ctx, code, intent, flags);
    }

    public static Notification build(Context ctx) {
        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.ic_media_play)
                .setContentTitle(title.isEmpty() ? "yiyunmusic" : title)
                .setContentText(artist)
                .setContentIntent(contentIntent(ctx))
                .setDeleteIntent(actionIntent(ctx, ACTION_STOP, 4))
                .setCategory(NotificationCompat.CATEGORY_TRANSPORT)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOnlyAlertOnce(true)
                .setOngoing(playing)
                .setShowWhen(false)
                .addAction(new NotificationCompat.Action(android.R.drawable.ic_media_previous, "上一首",
                        actionIntent(ctx, ACTION_PREV, 2)))
                .addAction(new NotificationCompat.Action(
                        playing ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play,
                        playing ? "暂停" : "播放",
                        toggleIntent(ctx)))
                .addAction(new NotificationCompat.Action(android.R.drawable.ic_media_next, "下一首",
                        actionIntent(ctx, ACTION_NEXT, 3)));

        if (artwork != null) b.setLargeIcon(artwork);

        MediaStyle style = new MediaStyle().setShowActionsInCompactView(0, 1, 2);
        if (session != null) style.setMediaSession(session.getSessionToken());
        b.setStyle(style);
        return b.build();
    }
}
