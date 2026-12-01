package com.yiyun.mobile;

import android.content.Intent;
import android.os.Handler;
import android.os.Looper;

import androidx.media3.common.Player;
import androidx.media3.exoplayer.ExoPlayer;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * 原生播放桥：JS 只负责界面，音频交给 ExoPlayer（Media3）播放。
 * 这样系统媒体卡 / 锁屏 / 厂商媒体面板都能正常接管。
 */
@CapacitorPlugin(name = "YiyunPlayer")
public class YiyunPlayerPlugin extends Plugin {

    private static YiyunPlayerPlugin instance;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private Runnable ticker;

    @Override
    public void load() {
        instance = this;
        try {
            getContext().startService(new Intent(getContext(), YiyunPlaybackService.class));
        } catch (Throwable ignored) {
        }
        startTicker();
    }

    static void pushState() {
        YiyunPlayerPlugin p = instance;
        if (p == null) return;
        p.handler.post(p::emitState);
    }

    private void emitState() {
        try {
            ExoPlayer player = PlaybackHolder.player;
            if (player == null) return;
            JSObject o = new JSObject();
            o.put("playing", player.isPlaying());
            o.put("position", player.getCurrentPosition() / 1000.0);
            long d = player.getDuration();
            o.put("duration", d > 0 ? d / 1000.0 : 0);
            o.put("buffering", player.getPlaybackState() == Player.STATE_BUFFERING);
            if (player.getMediaItemCount() > 0 && player.getCurrentMediaItem() != null) {
                o.put("mediaId", player.getCurrentMediaItem().mediaId);
            }
            notifyListeners("playerState", o);
        } catch (Throwable ignored) {
        }
    }

    private void startTicker() {
        if (ticker != null) return;
        ticker = new Runnable() {
            @Override
            public void run() {
                ExoPlayer player = PlaybackHolder.player;
                if (player != null && player.isPlaying()) emitState();
                handler.postDelayed(this, 800);
            }
        };
        handler.postDelayed(ticker, 800);
    }

    private ExoPlayer player() {
        ExoPlayer p = PlaybackHolder.player;
        if (p == null) {
            try {
                getContext().startService(new Intent(getContext(), YiyunPlaybackService.class));
            } catch (Throwable ignored) {
            }
        }
        return PlaybackHolder.player;
    }

    @PluginMethod
    public void play(PluginCall call) {
        ExoPlayer p = player();
        if (p == null) {
            call.reject("播放器还没准备好，请稍后再试");
            return;
        }
        String url = call.getString("url", "");
        if (url == null || url.isEmpty()) {
            call.reject("缺少播放地址");
            return;
        }
        try {
            p.setMediaItem(PlaybackHolder.buildItem(
                    url,
                    call.getString("id", ""),
                    call.getString("title", ""),
                    call.getString("artist", ""),
                    call.getString("album", ""),
                    call.getString("cover", "")));
            p.prepare();
            p.play();
            call.resolve();
            emitState();
        } catch (Throwable t) {
            call.reject("播放失败: " + t.getMessage());
        }
    }

    @PluginMethod
    public void pause(PluginCall call) {
        try {
            if (PlaybackHolder.player != null) PlaybackHolder.player.pause();
            call.resolve();
            emitState();
        } catch (Throwable t) {
            call.reject(t.getMessage());
        }
    }

    @PluginMethod
    public void resume(PluginCall call) {
        try {
            if (PlaybackHolder.player != null) PlaybackHolder.player.play();
            call.resolve();
            emitState();
        } catch (Throwable t) {
            call.reject(t.getMessage());
        }
    }

    @PluginMethod
    public void seek(PluginCall call) {
        try {
            double pos = call.getDouble("position", 0.0);
            if (PlaybackHolder.player != null) PlaybackHolder.player.seekTo((long) (pos * 1000));
            call.resolve();
            emitState();
        } catch (Throwable t) {
            call.reject(t.getMessage());
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        try {
            if (PlaybackHolder.player != null) {
                PlaybackHolder.player.pause();
                PlaybackHolder.player.clearMediaItems();
            }
            call.resolve();
            emitState();
        } catch (Throwable t) {
            call.reject(t.getMessage());
        }
    }

    @PluginMethod
    public void getState(PluginCall call) {
        try {
            ExoPlayer p = PlaybackHolder.player;
            JSObject o = new JSObject();
            o.put("playing", p != null && p.isPlaying());
            o.put("position", p != null ? p.getCurrentPosition() / 1000.0 : 0);
            long d = p != null ? p.getDuration() : 0;
            o.put("duration", d > 0 ? d / 1000.0 : 0);
            o.put("ready", p != null);
            call.resolve(o);
        } catch (Throwable t) {
            call.reject(t.getMessage());
        }
    }
}
