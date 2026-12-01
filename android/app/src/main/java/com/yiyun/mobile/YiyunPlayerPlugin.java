package com.yiyun.mobile;

import android.app.Activity;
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
 *
 * 注意：ExoPlayer 只能在主线程访问，而 Capacitor 的插件方法默认跑在
 * "CapacitorPlugins" 线程，所以所有播放操作都必须切回主线程执行。
 */
@CapacitorPlugin(name = "YiyunPlayer")
public class YiyunPlayerPlugin extends Plugin {

    private static YiyunPlayerPlugin instance;
    private final Handler main = new Handler(Looper.getMainLooper());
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

    /** 切主线程执行（拿不到 Activity 时用主线程 Handler 兜底） */
    private void onMain(Runnable action) {
        Activity activity = getActivity();
        if (activity != null) activity.runOnUiThread(action);
        else main.post(action);
    }

    static void pushState() {
        YiyunPlayerPlugin p = instance;
        if (p == null) return;
        p.main.post(p::emitState);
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
                main.postDelayed(this, 800);
            }
        };
        main.postDelayed(ticker, 800);
    }

    private void ensureService() {
        try {
            getContext().startService(new Intent(getContext(), YiyunPlaybackService.class));
        } catch (Throwable ignored) {
        }
    }

    @PluginMethod
    public void play(PluginCall call) {
        String url = call.getString("url", "");
        if (url == null || url.isEmpty()) {
            call.reject("缺少播放地址");
            return;
        }
        final String id = call.getString("id", "");
        final String title = call.getString("title", "");
        final String artist = call.getString("artist", "");
        final String album = call.getString("album", "");
        final String cover = call.getString("cover", "");

        ensureService();
        onMain(() -> {
            try {
                ExoPlayer p = PlaybackHolder.player;
                if (p == null) {
                    call.reject("播放器还没准备好，请稍后再试");
                    return;
                }
                p.setMediaItem(PlaybackHolder.buildItem(url, id, title, artist, album, cover));
                p.prepare();
                p.play();
                call.resolve();
                emitState();
            } catch (Throwable t) {
                call.reject("播放失败: " + t.getMessage());
            }
        });
    }

    /** 把整个播放队列交给 ExoPlayer：有相邻曲目，系统媒体卡才会出现上一首/下一首 */
    @PluginMethod
    public void setQueue(PluginCall call) {
        final com.getcapacitor.JSArray arr = call.getArray("items");
        final int startIndex = call.getInt("startIndex", 0);
        final double position = call.getDouble("position", 0.0);
        if (arr == null || arr.length() == 0) {
            call.reject("队列为空");
            return;
        }
        onMain(() -> {
            try {
                ExoPlayer p = PlaybackHolder.player;
                if (p == null) {
                    call.reject("播放器还没准备好");
                    return;
                }
                java.util.List<androidx.media3.common.MediaItem> list = new java.util.ArrayList<>();
                for (int i = 0; i < arr.length(); i++) {
                    org.json.JSONObject o = arr.optJSONObject(i);
                    if (o == null) continue;
                    list.add(PlaybackHolder.buildItem(
                            o.optString("url", ""),
                            o.optString("id", ""),
                            o.optString("title", ""),
                            o.optString("artist", ""),
                            o.optString("album", ""),
                            o.optString("cover", "")));
                }
                if (list.isEmpty()) {
                    call.reject("队列为空");
                    return;
                }
                int idx = Math.max(0, Math.min(startIndex, list.size() - 1));
                p.setMediaItems(list, idx, (long) (position * 1000));
                p.prepare();
                p.play();
                call.resolve();
                emitState();
            } catch (Throwable t) {
                call.reject("设置队列失败: " + t.getMessage());
            }
        });
    }

    @PluginMethod
    public void pause(PluginCall call) {
        onMain(() -> {
            try {
                if (PlaybackHolder.player != null) PlaybackHolder.player.pause();
                call.resolve();
                emitState();
            } catch (Throwable t) {
                call.reject(t.getMessage());
            }
        });
    }

    @PluginMethod
    public void resume(PluginCall call) {
        onMain(() -> {
            try {
                if (PlaybackHolder.player != null) PlaybackHolder.player.play();
                call.resolve();
                emitState();
            } catch (Throwable t) {
                call.reject(t.getMessage());
            }
        });
    }

    @PluginMethod
    public void seek(PluginCall call) {
        final double pos = call.getDouble("position", 0.0);
        onMain(() -> {
            try {
                if (PlaybackHolder.player != null) PlaybackHolder.player.seekTo((long) (pos * 1000));
                call.resolve();
                emitState();
            } catch (Throwable t) {
                call.reject(t.getMessage());
            }
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        onMain(() -> {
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
        });
    }

    @PluginMethod
    public void getState(PluginCall call) {
        onMain(() -> {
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
        });
    }
}
