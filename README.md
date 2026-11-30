# Matt Skills Deck for OpenCode V2

[English](https://github.com/LeakDog/dsh-mattpocock-skills-deck/blob/main/docs/README.en.md)

Matt Skills Deck 把项目工单、任务地图和 [Matt Pocock 的工程技能](https://github.com/mattpocock/skills) 接入 OpenCode V2。Desktop 侧栏可以浏览项目进度，对话中的 `deck_*` 工具可以读取和更新工单。

## 功能

- 在 **MattSkills** 侧栏查看工单、评论、探索地图、实施规格、子票和阻塞关系，也可浏览 GitHub 拉取请求。
- 复用 GitHub、GitLab 和本地 Markdown 后端。已有 `.scratch/` 工单和地图无需转换。
- 输入框上方的 **MattSkills** 胶囊可展开常用操作；空间不足时先缩短文字，再隐藏文字或自动收起。
- 随包提供 27 个技能。项目已有同名技能时，继续使用 OpenCode 原本选中的版本。

## 安装与使用

1. 克隆本仓库的 `main` 分支，按 [OpenCode V2 构建与安装指南](https://github.com/LeakDog/dsh-mattpocock-skills-deck/blob/main/opencode/README.md) 安装依赖并构建。
2. 把仓库内 `opencode/` 的绝对路径加入 OpenCode 的 `opencode.jsonc` 配置。使用 Desktop 侧栏时，添加到全局配置。
3. 在 Desktop 的本机会话中输入 `/matt-skills`，或在侧栏 **+** 菜单选择 **MattSkills**。首次使用时在面板内选择当前项目的工单后端。

GitHub 后端使用本机登录的 `gh` 账号。建标签和改票需要 `push` 权限，改指派和流转标签需要 `triage` 权限；只读账号仍可浏览。GitLab 后端使用 `glab`。

设置页的 **检查更新** 比较本地构建与本 Fork 的 `main` 分支。更新源码后重新构建即可。原版 DSH 的设置和会话历史不会自动导入 OpenCode。

## 来源与许可

移植自 [FeatherHunter/dsh-mattpocock-skills-deck](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck)，沿用 [MIT 许可](https://github.com/LeakDog/dsh-mattpocock-skills-deck/blob/main/LICENSE)。使用 DSH 的用户可在上游查看原版的安装说明。

<details>
<summary>上游贡献者</summary>

<!-- THANKS-TABLE-ZH-START -->
| 贡献者 | 致敬 | 贡献 |
| --- | --- | --- |
| [@qawse110](https://github.com/qawse110) | 💐 | [#1960](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1960) [#1961](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1961) [#1962](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1962) [#1963](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1963) [#1964](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1964) [#1965](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1965) [#1966](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1966) [#1967](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1967) [#1968](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1968) [#1969](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1969) |
| [@zhengcookie](https://github.com/zhengcookie) | 🌹🌹🌹🌹🌹🌹 | [#960](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/960) [#1003](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1003) [#1160](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1160) [#1291](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1291) [#1942](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1942) [#1005](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/discussions/1005) |
| [@pioneerAlone](https://github.com/pioneerAlone) | 🌹🌹🌹🌹🌹🌹 | [#234](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/234) [#274](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/274) [#298](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/298) [#645](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/645) [#273](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/pull/273) [#316](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/pull/316) |
| [@tlaunog001](https://github.com/tlaunog001) | 🌹🌹🌹🌹🌹 | [#1973](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1973) [#1974](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1974) [#1975](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1975) [#1971](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/pull/1971) [#1972](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/pull/1972) |
| [@15326325141](https://github.com/15326325141) | 🌹🌹🌹🌹🌹 | [#1786](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1786) [#1788](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1788) [#1789](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1789) [#1790](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1790) [#1791](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1791) |
| [@wassup-u](https://github.com/wassup-u) | 🌹🌹🌹🌹 | [#1954](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1954) [#1955](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1955) [#1956](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1956) [#1957](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1957) |
| [@Shimmernight](https://github.com/Shimmernight) | 🌹🌹🌹🌹 | [#277](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/277) [#106](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/pull/106) [#275](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/pull/275) [#287](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/pull/287) |
| [@0FN50](https://github.com/0FN50) | 🌹🌹🌹 | [#1949](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1949) [#1950](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1950) [#1951](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1951) |
| [@Drayee](https://github.com/Drayee) | 🌹🌹🌹 | [#1101](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1101) [#1606](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1606) [#1941](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1941) |
| [@SAXEM1997](https://github.com/SAXEM1997) | 🌹🌹🌹 | [#1566](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1566) [#1612](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1612) [#1879](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1879) |
| [@gzy31007](https://github.com/gzy31007) | 🌹🌹🌹 | [#1272](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1272) [#1273](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1273) [#1838](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1838) |
| [@ACGNnsj](https://github.com/ACGNnsj) | 🌹🌹🌹 | [#1498](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1498) [#1809](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1809) [#1771](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/pull/1771) |
| [@anupamme](https://github.com/anupamme) | 🌹🌹🌹 | [#727](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/pull/727) [#728](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/pull/728) [#1156](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/pull/1156) |
| [@9agj](https://github.com/9agj) | 🌹🌹🌹 | [#992](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/992) [#993](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/993) [#994](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/994) |
| [@f2406293319-star](https://github.com/f2406293319-star) | 🌹🌹 | [#1859](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1859) [#1880](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1880) |
| [@CypressStar](https://github.com/CypressStar) | 🌹🌹 | [#1671](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1671) [#1808](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1808) |
| [@q4452542007](https://github.com/q4452542007) | 🌹🌹 | [#1555](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1555) [#1578](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/discussions/1578) |
| [@Niefee](https://github.com/Niefee) | 🌹🌹 | [#1516](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1516) [#1569](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1569) |
| [@654970](https://github.com/654970) | 🌹🌹 | [#1375](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1375) [#1481](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1481) |
| [@xingmulee](https://github.com/xingmulee) | 🌹🌹 | [#1421](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1421) [#1422](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1422) |
| [@776317107](https://github.com/776317107) | 🌹🌹 | [#1375](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1375) [#1376](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/pull/1376) |
| [@qq1393950873-bit](https://github.com/qq1393950873-bit) | 🌹🌹 | [#970](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/970) [#974](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/pull/974) |
| [@hyperion2144](https://github.com/hyperion2144) | 🌹🌹 | [#110](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/110) [#646](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/646) |
| [@arnold117](https://github.com/arnold117) | 🌹🌹 | [#574](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/574) [#575](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/pull/575) |
| [@tafcear](https://github.com/tafcear) | 🌹🌹 | [#422](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/422) [#432](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/432) |
| [@xiSage](https://github.com/xiSage) | 🌹🌹 | [#435](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/435) [#436](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/discussions/436) |
| [@angenet](https://github.com/angenet) | 🌹🌹 | [#262](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/262) [#295](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/295) |
| [@meimei-123](https://github.com/meimei-123) | 🌹 | [#1977](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1977) |
| [@Stinganran](https://github.com/Stinganran) | 🌹 | [#1976](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1976) |
| [@ajhillman](https://github.com/ajhillman) | 🌹 | [#1970](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1970) |
| [@sukoya](https://github.com/sukoya) | 🌹 | [#1959](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1959) |
| [@zuojinxin](https://github.com/zuojinxin) | 🌹 | [#1958](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1958) |
| [@mxn404](https://github.com/mxn404) | 🌹 | [#1953](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/discussions/1953) |
| [@zhaolj](https://github.com/zhaolj) | 🌹 | [#1952](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/pull/1952) |
| [@Ryanzhaov](https://github.com/Ryanzhaov) | 🌹 | [#1948](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/discussions/1948) |
| [@metapeka](https://github.com/metapeka) | 🌹 | [#1940](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1940) |
| [@fogandsun-5467](https://github.com/fogandsun-5467) | 🌹 | [#1939](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1939) |
| [@ericheroster](https://github.com/ericheroster) | 🌹 | [#1906](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1906) |
| [@liuke101](https://github.com/liuke101) | 🌹 | [#1875](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1875) |
| [@Creativeguys037](https://github.com/Creativeguys037) | 🌹 | [#1781](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/discussions/1781) |
| [@jimorsm](https://github.com/jimorsm) | 🌹 | [#1779](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1779) |
| [@clipsheep6](https://github.com/clipsheep6) | 🌹 | [#1767](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1767) |
| [@Ba7nice](https://github.com/Ba7nice) | 🌹 | [#1733](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1733) |
| [@shadapang](https://github.com/shadapang) | 🌹 | [#1672](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1672) |
| [@yzysdq](https://github.com/yzysdq) | 🌹 | [#1621](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1621) |
| [@SupingZhou](https://github.com/SupingZhou) | 🌹 | [#1598](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1598) |
| [@danyanp](https://github.com/danyanp) | 🌹 | [#1595](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1595) |
| [@Iwassoobsessedwith](https://github.com/Iwassoobsessedwith) | 🌹 | [#1568](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1568) |
| [@TangSuann](https://github.com/TangSuann) | 🌹 | [#1505](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1505) |
| [@nolifeking0916](https://github.com/nolifeking0916) | 🌹 | [#1504](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1504) |
| [@GuanpengLu](https://github.com/GuanpengLu) | 🌹 | [#1478](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/pull/1478) |
| [@zyf0625-990](https://github.com/zyf0625-990) | 🌹 | [#1476](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1476) |
| [@Lichxier](https://github.com/Lichxier) | 🌹 | [#1435](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1435) |
| [@mdc707](https://github.com/mdc707) | 🌹 | [#1394](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/discussions/1394) |
| [@firewfly](https://github.com/firewfly) | 🌹 | [#1392](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1392) |
| [@lilincen](https://github.com/lilincen) | 🌹 | [#1301](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/discussions/1301) |
| [@2980691758](https://github.com/2980691758) | 🌹 | [#998](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/998) |
| [@WDXXZH](https://github.com/WDXXZH) | 🌹 | [#1137](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1137) |
| [@30892096](https://github.com/30892096) | 🌹 | [#1100](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/1100) |
| [@fishke22](https://github.com/fishke22) | 🌹 | [#1000](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/pull/1000) |
| [@jack2jiehua](https://github.com/jack2jiehua) | 🌹 | [#930](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/930) |
| [@asesr](https://github.com/asesr) | 🌹 | [#926](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/926) |
| [@SKADI0718](https://github.com/SKADI0718) | 🌹 | [#856](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/856) |
| [@li873582595](https://github.com/li873582595) | 🌹 | [#835](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/835) |
| [@zerocodefast](https://github.com/zerocodefast) | 🌹 | [#823](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/823) |
| [@seameafst](https://github.com/seameafst) | 🌹 | [#793](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/793) |
| [@SbDonger](https://github.com/SbDonger) | 🌹 | [#640](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/640) |
| [@snmtg1008](https://github.com/snmtg1008) | 🌹 | [#476](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/476) |
| [@dis0neplay](https://github.com/dis0neplay) | 🌹 | [#493](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/pull/493) |
| [@21967201](https://github.com/21967201) | 🌹 | [#321](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/pull/321) |
| [@271912980](https://github.com/271912980) | 🌹 | [#257](https://github.com/FeatherHunter/dsh-mattpocock-skills-deck/issues/257) |
<!-- THANKS-TABLE-ZH-END -->

</details>
