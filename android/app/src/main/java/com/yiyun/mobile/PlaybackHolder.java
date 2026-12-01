package com.yiyun.mobile;

import android.net.Uri;

import androidx.media3.common.MediaItem;
import androidx.media3.common.MediaMetadata;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.session.MediaSession;

/**
 * 播放器单例：前台服务创建，插件通过它控制。
 */
public final class PlaybackHolder {
    static ExoPlayer player;
    static MediaSession session;

    private PlaybackHolder() {
    }

    static MediaItem buildItem(String url, String id, String title, String artist, String album, String cover) {
        MediaMetadata.Builder md = new MediaMetadata.Builder()
                .setTitle(title)
                .setArtist(artist)
                .setAlbumTitle(album);
        if (cover != null && !cover.isEmpty()) {
            md.setArtworkUri(Uri.parse(cover));
        }
        return new MediaItem.Builder()
                .setMediaId(id == null ? "" : id)
                .setUri(url)
                .setMediaMetadata(md.build())
                .build();
    }
}
