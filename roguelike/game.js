'use strict';

// 方案 A · 三分钟割草 —— 入口：只做创建与启动

const createApp = require('./core/app').createApp;

const app = createApp();

app.start();
