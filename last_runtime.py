"""只读查看独立诊断版；默认不读存档或其他端口的数据。"""
import json
import sys
from pathlib import Path

directory = Path(__file__).resolve().parent / "logs"
records = []
for name in ["runtime.previous.jsonl", "runtime.jsonl"]:
    src = directory / name
    if src.is_file():
        for line in src.read_text(encoding="utf-8").splitlines():
            try:
                records.append(json.loads(line))
            except ValueError:
                continue
print("日志：", directory)
if not records:
    print("尚无运行记录。请先打开 http://127.0.0.1:8766/ 。")
    raise SystemExit
kinds = {"start":"启动","new_game":"开局","load":"读档","save":"存档","save_error":"未存成","save_local_only":"仅保存至客户端",
         "load_error":"读档异常","suspended":"主循环保护","frame_stall":"前台帧停滞","resumed":"帧恢复",
         "error":"脚本异常","rejection":"未处理异步异常","loop_error":"主循环异常","step_error":"子系统异常",
         "slow_frame":"慢帧","status":"定期状态"}
def summary(r):
    s=r.get("state",{})
    stamp=r.get("time","?")[:19].replace("T"," ")
    when=""
    if "day" in s:
        hour,minute=divmod(s.get("minute",0),60)
        when=f"第{s['day']}天 {hour:02d}:{minute:02d} | {s.get('layer','-')} | {s.get('fps','-')} FPS"
    details=" ".join(filter(None,[str(r.get("error","")), " ".join(r.get("sites",[]))]))
    if "ms" in r:
        details=str(r["ms"])+"ms "+details
    print(stamp, kinds.get(r["kind"], r["kind"]), r.get("phase",""),when,details)
print("\n最近一条：")
summary(records[-1])
events=[r for r in records if r.get("kind") not in {"start","new_game","load","save","status"}]
print("\n最近 12 条异常和恢复记录：")
for r in events[-12:]:
    summary(r)
if not events:
    print("尚无异常记录。记录器不能追溯旧页面。")
last=next((r for r in reversed(events) if r["kind"]=="frame_stall"),None)
if last:
    print("\n最近一次前台帧停滞之前的采样（最后阶段不等于根因）：")
    print("帧号    速度    门人    灵兽    敌人    掉落    粒子    渲染毫秒")
    for s in last.get("history",[]):
        print("".join(str(s.get(k,"-")).ljust(8) for k in ["frame","speed","pawns","animals","enemies","drops","particles","renderMs"]))
