package com.yiyun.mobile;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // 原生媒体会话（锁屏 / 通知栏 / 厂商灵动岛）
        registerPlugin(YiyunMediaPlugin.class);
        registerPlugin(YiyunPlayerPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
