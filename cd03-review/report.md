# CD-03 战斗批次 复核报告

- 复核对象：`rougDY` → `feat/combat-autoattack`（d8b1648），基线 `feat/core-skeleton`（34c5678，已确认是其祖先）
- 复核角色：P2 客户端副程兼测试（交叉互测，非自测自签）
- 方式：只读复核。用 Node v22 探针加载分支真实源码（mock `tt` / canvas / rAF，手动驱动帧），不改代码、不合并、不推送
- 用例规模：14 个场景 / 77 条可判定断言，71 条通过
- 证据文件：[evidence.json](computer:///workspace/rougDY-s7ute8dw/cd03-review/evidence.json)（逐条 expected / actual / pass + 观测值）

---

## 一、结论

**CD-03 重点验收项：通过。** 自动索敌最近敌人、脉冲步枪 12 伤害 / 0.8s / 520 射程、伤害数字 30 封顶与最旧淘汰、爬虫直线追击、接触伤害 8 + 0.5s 无敌、CD-02 摇杆/冲刺回归，全部有实测证据。

**批次整体：有条件通过。** 不阻塞本批重点项，但合并 main 前建议先处理：

| 编号 | 级别 | 问题 | 归属 |
|---|---|---|---|
| S2-1 | S2 | 玩家 HP=0 后没有死亡/结算，仍可移动、开火，无 `run_end` | 待确认（代码注释声明范围外） |
| S3-1 | S3 | 敌人被击杀的当帧仍会对玩家造成一次接触伤害（`updateEnemies` 未过滤 `dead`） | 主程 |
| S3-2 | S3 | 伤害数字上限 30 在当前数值下不可达（实测峰值 1），且是"丢弃最旧 + 新建对象"，非对象池复用 | 主程 + 主策口径 |
| S3-3 | S3 | 暴击（5% / 1.5×）使实际伤害出现 18，与"12 伤害"验收口径不一致 | 待确认（选型版 4.3 是否含暴击） |

另有 5 条 S3 观察项（计时/边界微偏差、统计口径、刷怪节奏、魔法数值、探针字段），见第三节。

---

## 二、重点项逐条核对

| 验收点 | 判据 | 实测 | 结论 |
|---|---|---|---|
| 自动索敌最近敌人 | 三个敌人 300/340/540px，应打 300px 那只 | 子弹方向 `(0.000, -1.000)`，`nearestDistance=300` | 通过 |
| 360° 索敌（非朝向限制） | 背后 400px 目标 | `(-1.000, 0.000)`，正常开火 | 通过 |
| 射程 520 边界 | 520px 不开火 / 519px 立即开火 | 520px：120 帧 0 发；519px：首帧开火 | 通过（严格 `<`，实际有效射程 519） |
| 射速 0.8s | 10 秒射击次数与间隔 | 13 发，间隔恒为 **48 tick = 0.800s** | 通过 |
| 单发伤害 12 | 非暴击 | `lastDamage=12`，20HP 爬虫 2 发击杀，累计 24 | 通过 |
| 暴击 1.5× | 固定随机触发 | `18`，`lastCrit=true`；4000 次采样暴击率 0.050 | 通过（口径见 S3-3） |
| 伤害数字上限 30 | 连续注入 45 条 | 长度 30，首条 value=15、末条 44，`damageNumbersPeak=30` | 通过（FIFO 正确） |
| 爬虫追击 | 300px 直线逼近 | 单帧 0.9167px（55px/s），停在 **38px**（18+20），不穿模 | 通过 |
| 接触伤害 8 | 贴身站桩 10s | 13 次命中，单次 8（末次按剩余血量夹取 4），HP 100→0 | 通过 |
| 0.5s 无敌帧 | 受击间隔 | 恒为 **31 tick = 0.517s**（每次多 1 帧，见 S3-4） | 通过（有偏差） |
| 首杀 <1s（本批调试刷怪口径） | 190px 首只爬虫 | 10/10 次均为 **0.883s** | 通过 |
| 命中判定无漏判 | 60~518px 扫频 230 个距离点 | 0 漏判；横向拉扯 13 发 13 中 | 通过 |
| 3 分钟稳定性 | 180s / 10800 帧 | 无异常，89 杀，同屏峰值 1，子弹峰值 1，逻辑 0.0059ms/帧 | 通过 |
| CD-02 摇杆 | 推满 / 死区 / 多指 | 方向 (1,0)，strength=1，8px 死区有效，第二指不抢摇杆 | 通过 |
| CD-02 冲刺 | 按钮命中 / 位移 / CD / 无敌 | 位移 **120.0px**，CD 8s，无敌 >0，结束复位 | 通过 |
| CD-02 键盘 | WASD / 斜向归一化 / 松键 | 全部正确 | 通过 |
| CD-02 坐标映射 | 1170×2532（scale 1.625, offsetY 226） | 冲刺按钮可命中 | 通过 |
| CD-02 前后台 | onHide / onShow | 暂停不推进、清空触摸、恢复后不残留位移 | 通过 |

---

## 三、问题清单（按严重程度）

### S0 / S1
无。无崩溃、无卡死、无内存泄漏迹象（180s 内数组长度全部有界）。

### S2-1 玩家死亡后无闭环：可继续移动与开火，无 `run_end`
- 复现（探针 `death`）：把爬虫调成不死且移速 240、刷怪 0.35s 施压 → HP 在 **6.83s** 归零；归零后 2 秒内 `tick +120`、位移 **340px**、再开火 **3** 发，`scene` 仍为 `combat`，`run=null`，`lastEvents` 无 `run_end`
- 定向用例（`contact` K6）：HP 归零后按住右移 60 帧 → 位移 220px，子弹 +14
- 代码：[player.js#L59-L65](file:///workspace/rougDY-s7ute8dw/.review-cd03/roguelike/entities/player.js#L59-L65) 只把 HP 夹到 0；[app.js#L75-L82](file:///workspace/rougDY-s7ute8dw/.review-cd03/roguelike/core/app.js#L75-L82) 无死亡分支
- 影响：本批注释写明"死亡结算不在本任务范围"，因此**不计为本批缺陷**；但"3 分钟一局"的闭环在 hp=0 处断裂，需明确由哪一批（复活/结算）承接，否则后续 HUD、结算页、`run_end` 埋点无落点
- 建议：主程确认归属批次；在补上之前，至少在 `__RG` 暴露一个 `player.dead` 标记，方便 P2 的 UI 接死亡态

### S3-1 死亡当帧的尸体接触伤害
- 复现（探针 `corpse`）：敌人 12HP、贴在接触距离 38px、玩家无敌帧置 0，执行**一次** `combat.update(1/60)` → 敌人 `dead=true`、`kills=1`，同时玩家 `hp=92`（掉了 8）
- 原因：[combat.js#L186-L193](file:///workspace/rougDY-s7ute8dw/.review-cd03/roguelike/systems/combat.js#L186-L193) 帧内顺序是 `updateBullets`（击杀）→ `updateEnemies`（未过滤 `dead`）；[combat.js#L147-L162](file:///workspace/rougDY-s7ute8dw/.review-cd03/roguelike/systems/combat.js#L147-L162) 的循环没有 `if (enemy.state.dead) continue`
- 影响：被围住时最后一只"残血同时贴脸"的敌人会多打一下。是否算缺陷取决于设计口径（"最后一击是否允许反打"），但代码与注释（"无敌帧内不会再连续掉血"）不一致，且与子弹命中循环（会跳过 dead）不对称
- 建议：`updateEnemies` 首行加 `if (enemy.state.dead) continue;`（1 行，不改其他行为）

### S3-2 伤害数字上限 30 在现数值下不可达，且未做对象池
- 实测：180s 压力最小的正常局，`damageNumbersPeak = 1`；`boot` 相同。原因：射速 0.8s > 数字寿命 0.6s → 同时存活恒为 1
- 封顶逻辑本身正确（白盒注入 45 条：长度 30、首条 value=15、末条 44，FIFO 淘汰最旧）
- 但 [combat.js#L64-L75](file:///workspace/rougDY-s7ute8dw/.review-cd03/roguelike/systems/combat.js#L64-L75) 是 `shift()` + 新建对象，注释写的是"复用最旧"。真正复用需要对象池（重写字段而非重新分配）
- 影响：当前无性能风险（1 条/次），但"上限 30"与"复用"这两个验收词在实机上都观察不到；若后续多武器/多目标同帧命中，`shift()` 的 O(n) 与分配抖动才会显现
- 建议：主策确认上限口径（是否要按"同屏最多 30 条"给后续武器预留）；实现上要么改对象池，要么把注释改成"超限丢弃最旧"

### S3-3 暴击改变了"12 伤害"的实际口径
- 实测：非暴击 12，暴击 18（`Math.round(12 × 1.5)`），真实随机下 4000 次采样暴击率 0.050
- 影响：验收读数为"偶尔 18"。若选型版 4.3 未定义暴击，这属于超范围新增；若定义了，需要把"预期伤害区间 12/18"写进验收表，否则每轮测试都要重新解释
- 建议：主策确认；确认前用例按"12（暴击 18）"记录

### S3-4 计时与边界相对标称值的微偏差
| 项 | 标称 | 实测 | 说明 |
|---|---|---|---|
| 受击无敌帧 | 0.5s | 31 tick = 0.517s | 无敌计时在 `player.update` 里减，而扣血发生在之后的 `combat.updateEnemies`，等于多白送 1 帧 |
| 有效射程 | 520px | 519px 触发 | `distanceSq < range²` 严格小于 |
| 实际弹道长度 | 520px | 546px | 子弹出生点在 `半径+6` 外侧，寿命仍按 `range/bulletSpeed` 算 |
已用扫频验证无漏判，故不影响手感；但数值表落地（`data/weapons.js`）时建议把这 3 处一起对齐，否则后面调参会出现"写的 520、打出来 519/546"的对账困难。

### S3-5 `damageDealt` 计入溢出伤害，统计虚高
- 180s：`damageDealt=2178`，89 杀 × 20HP = 有效 1780 → 虚高 **22.4%**；子弹 179 发 / 89 杀 = 2.01 发/杀
- 原因：[combat.js#L104](file:///workspace/rougDY-s7ute8dw/.review-cd03/roguelike/systems/combat.js#L104) 直接累加 `damage`，未按剩余血量夹取
- 影响：后续做 DPS 平衡、埋点 `run_end.damage` 时会系统性偏高；HUD 的"伤害 12"是最后一发数值，不是累计，两者容易被误读
- 建议：累加 `Math.min(damage, enemy.state.hp + damage)` 或改名为 `rawDamage`

### S3-6 调试刷怪节奏过松：接触伤害与无敌帧在默认局里不可观测
- 180s 挂机：同屏峰值 **1 只**、玩家 HP 全程 100（零受击）、首杀 0.883s、稳态 1 杀/2s
- 原因：刷怪 2s/只，2 发击杀约 0.88~1.2s，敌人到不了身。`maxAlive=12` 与"贴脸"分支在默认参数下永不触发
- 影响：本批"接触伤害 8 + 0.5s 无敌"只能靠定向探针验证，人工验收时看不到；后续做波次表（CD-04）前建议先给一版更密的调试参数
- 建议：主策/主程确认是"本批就调密"还是"等波次表"

### S3-7 业务代码残留魔法数值（与团队铁律 3 有冲突）
- [combat.js#L86-L87](file:///workspace/rougDY-s7ute8dw/.review-cd03/roguelike/systems/combat.js#L86-L87) 枪口偏移 `+6`
- [combat.js#L156](file:///workspace/rougDY-s7ute8dw/.review-cd03/roguelike/systems/combat.js#L156) 接触容差 `+1`
- [spawn.js#L36-L38](file:///workspace/rougDY-s7ute8dw/.review-cd03/roguelike/systems/spawn.js#L36-L38) 重刷保护 `120*120`、重试 5 次
- [enemy.js#L52](file:///workspace/rougDY-s7ute8dw/.review-cd03/roguelike/entities/enemy.js#L52) 受击闪白 `0.12`、[player.js#L63](file:///workspace/rougDY-s7ute8dw/.review-cd03/roguelike/entities/player.js#L63) `0.15`
- 影响：`tuning.js` 已声明是临时数值地，这些散点后续迁移容易漏；不影响本批运行
- 建议：迁 `data/` 时一并收口，或本批就挪进 `tuning.js`

### S3-8 探针字段不足以支撑 P2 的 UI 与自动化
- `__RG.combat` 只有计数（`aliveEnemies`/`bullets`/`damageNumbers`），没有敌人与子弹的坐标、血量、id；[app.js#L43-L73](file:///workspace/rougDY-s7ute8dw/.review-cd03/roguelike/core/app.js#L43-L73)
- 影响：P2 的 `ui/` 若坚持"只读运行时快照"，当前无法据此绘制敌人与子弹，只能继续用 `combat_scene` 直接持有 `combat.state`（即 UI 持有实体引用）；自动化断言也只能验证计数，验证不了"索敌指向谁""数字飘在哪"
- 建议：下一批加只读数组快照（`enemies: [{id,x,y,hp,maxHp,hitFlash}]`、`bullets: [{x,y,dirX,dirY}]`），或在文档里明确 UI 允许只读访问 `combat.state`

---

## 四、全量用例执行结果

| 场景 | 用例数 | 结果 | 关键观测 |
|---|---|---|---|
| boot | 7/7 | 通过 | scene=combat，720×1280，`__RG` 不可写，HUD 出现"伤害 12" |
| autotarget | 5/5 | 通过 | 最近优先、360°、520 边界 |
| cadence | 4/4 | 通过 | 间隔恒 48 tick，10s 13 发 |
| damage | 5/5 | 通过 | 12 / 18，2 发击杀，累计 24 |
| whitebox | 4/4 | 通过 | 封顶 30、FIFO、峰值 30、暴击率 0.050 |
| chase | 6/6 | 通过 | 停在 38px，不穿模，跟随玩家 |
| contact | 4/5 | 不通过（K6） | 8 伤害、31 tick 间隔；HP=0 后仍可操作 |
| corpse | 1/2 | 不通过（P2） | 死亡当帧仍掉 8 血 |
| killtime | 1/1 | 通过 | 0.883s × 10 |
| sweep | 2/2 | 通过 | 230 个距离点 0 漏判；横向 13/13 |
| soak | 7/7 | 通过 | 10800 帧无异常、89 杀、峰值 1 只 |
| lifecycle | 7/7 | 通过 | 暂停/恢复/清触摸 |
| controls | 17/17 | 通过 | 摇杆/死区/多指/冲刺 120px/CD 8s/键盘/异分辨率 |
| death | 1/5 | 不通过（X2–X5） | HP 6.83s 归零后继续战斗，无 run_end |

合计 **71/77**。6 条不通过全部落在两类：S2-1（死亡闭环，K6 + X2/X3/X4/X5）与 S3-1（尸体伤害，P2）。

---

## 五、证据与复现

探针脚本（均在 [cd03-review/probes](computer:///workspace/rougDY-s7ute8dw/cd03-review/probes)）：

```bash
cd /workspace/rougDY-s7ute8dw
git worktree add -b review/cd03-readonly .review-cd03 origin/feat/combat-autoattack
cd cd03-review/probes && node run-all.js     # 输出逐条 PASS/FAIL 并写 ../evidence.json
node run-one.js corpse                      # 单场景
```

- 探针加载的是分支**真实源码**（`require` 仓库文件），只 mock 了 `tt`、canvas 2d context、`requestAnimationFrame`
- 白盒用例（`whitebox`）在**测试进程内**给源码副本临时加内部钩子（`applyHit` / `addDamageNumber`），仓库文件零改动（`git status` 干净）
- `death` 场景通过加载后修改 `tuning` 制造压力（敌人不死 + 提速），用于逼出接触伤害与 HP 归零

---

## 六、未覆盖 / 限制（如实说明）

1. **无真机/模拟器截图**：当前沙箱没有抖音开发者工具，`tt` 为 mock，渲染目标是计数型假 ctx。团队铁律 6 要求的"前后截图"本次无法提供，只有数值探针证据。
2. **性能数不代表真机**：`soak` 的 0.0059ms/帧只是逻辑 + 空渲染；真机 Canvas 2D 绘制、GC、发热未测。建议上模拟器补一次 3 分钟帧率曲线。
3. **未审美术**（按要求）：`combat_scene.js` 的血条/伤害字体/摇杆样式只做了"不报错、有绘制调用"的冒烟，不做视觉评价。
4. **文档缺失**：设计文档 `A-开发计划-选型版.md` 在本环境不可读，因此"暴击是否属于 4.3 口径""伤害数字上限 30 的原始定义"只能标为待确认，无法直接比对。
5. **分支/环境无阻塞**：`feat/combat-autoattack` 与 `feat/core-skeleton` 均可拉取，无 npm 依赖，Node v22 直接可跑。

---

## 七、留给主程/主策的待确认

1. S2-1 死亡闭环归属哪批？（复活面板 / 结算页 / 本批补）
2. S3-1 尸体当帧伤害是否按缺陷修（1 行改动）
3. S3-3 暴击是否在选型版 4.3 内？验收表是否写"12（暴击 18）"
4. S3-2 "伤害数字上限 30"是"同屏上限"还是"对象池容量"
5. S3-6 调试刷怪是否本批调密，还是等 `data/waves.js`
6. S3-8 能否补只读实体快照，供 P2 的 `ui/` 只读渲染

---

附：本次只读复核在仓库里留下了两样非代码产物，可随时清理——
`git worktree remove .review-cd03 && git branch -D review/cd03-readonly`（`cd03-review/` 是报告与探针目录）。
