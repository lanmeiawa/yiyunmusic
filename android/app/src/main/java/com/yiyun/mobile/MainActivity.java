package com.yiyun.mobile;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // 播放与媒体会话统一由 Media3 的 YiyunPlaybackService 负责
        registerPlugin(YiyunPlayerPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
