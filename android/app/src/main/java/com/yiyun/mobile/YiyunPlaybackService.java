package com.yiyun.mobile;

import androidx.annotation.Nullable;
import androidx.media3.common.Player;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.session.MediaSession;
import androidx.media3.session.MediaSessionService;

/**
 * 原生播放服务。
 *
 * Media3 的 MediaSessionService 会自己维护媒体通知、前台服务与 MediaSession，
 * 系统媒体卡、锁屏、ColorOS 媒体面板读取的就是它——这是厂商 UI 唯一稳定认可的入口。
 */
public class YiyunPlaybackService extends MediaSessionService {

    @Override
    public void onCreate() {
        super.onCreate();
        try {
            ExoPlayer player = new ExoPlayer.Builder(this).build();
            MediaSession session = new MediaSession.Builder(this, player).build();
            PlaybackHolder.player = player;
            PlaybackHolder.session = session;

            player.addListener(new Player.Listener() {
                @Override
                public void onIsPlayingChanged(boolean isPlaying) {
                    YiyunPlayerPlugin.pushState();
                }

                @Override
                public void onPlaybackStateChanged(int state) {
                    YiyunPlayerPlugin.pushState();
                }
            });
        } catch (Throwable ignored) {
        }
    }

    @Nullable
    @Override
    public MediaSession onGetSession(MediaSession.ControllerInfo controllerInfo) {
        return PlaybackHolder.session;
    }

    @Override
    public void onDestroy() {
        try {
            if (PlaybackHolder.session != null) {
                PlaybackHolder.session.release();
                PlaybackHolder.session = null;
            }
            if (PlaybackHolder.player != null) {
                PlaybackHolder.player.release();
                PlaybackHolder.player = null;
            }
        } catch (Throwable ignored) {
        }
        super.onDestroy();
    }
}
