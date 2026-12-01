package com.yiyun.mobile;

import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;

import androidx.core.app.ServiceCompat;

/**
 * 媒体播放前台服务。
 *
 * Android 14 起，媒体类应用必须用 foregroundServiceType="mediaPlayback" 的前台服务，
 * 系统（含 ColorOS 的媒体卡/灵动岛类 UI）才会把本应用当成“正在播放”的媒体应用。
 * 这里只负责把已有通知提升为前台通知，音频解码仍在 WebView。
 */
public class YiyunMediaService extends Service {

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ServiceCompat.startForeground(
                        this,
                        MediaNotify.NOTIFICATION_ID,
                        MediaNotify.build(this),
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            } else {
                startForeground(MediaNotify.NOTIFICATION_ID, MediaNotify.build(this));
            }
        } catch (Throwable ignored) {
        }
        return START_STICKY;
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
