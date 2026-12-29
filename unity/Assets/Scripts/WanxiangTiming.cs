using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Globalization;
using UnityEngine;

namespace LingShu.Field
{
    public sealed partial class ValleyGame
    {
        // Measurements use wall-clock time between Update calls, not capped game delta.
        readonly List<double> frameMS = new List<double>(1800), tilesMS = new List<double>(512),
            sectorMS = new List<double>(750), imageMS = new List<double>(220), feedMS = new List<double>(1200);
        double frameAt,feedAt,peakFrame;
        int over50;
        bool sampling;
        string samplePhase;
        int stalls,hangs,received;
        static double NowMS => Time.realtimeSinceStartupAsDouble*1000;
        void MeasureFrame()
        {
            var now=NowMS;
            if(!booting&&!Background&&frameAt>0){
                peakFrame=Math.Max(peakFrame,now-frameAt);
                if(now-frameAt>=50)over50++;
            }
            if(sampling && !Background && frameAt>0){
                double dt=now-frameAt;
                frameMS.Add(dt);
                if(dt>=33.34)stalls++;
                if(dt>=50)hangs++;
            }
            frameAt=now;
        }
        void MeasureFeed()
        {
            double now=NowMS;
            if(sampling && feedAt>0)feedMS.Add(now-feedAt);
            feedAt=now;
        }
        void BeginMeasure(string phase)
        {
            samplePhase=phase;sampling=true;frameMS.Clear();tilesMS.Clear();sectorMS.Clear();imageMS.Clear();feedMS.Clear();
            stalls=hangs=received=0;frameAt=feedAt=0;
        }
        void EndMeasure()
        {
            sampling=false;
            string Stats(string category,List<double> rows){
                string F(double x)=>x.ToString("0.0",CultureInfo.InvariantCulture);
                if(rows.Count==0)return category+" none";
                File.WriteAllLines(Path.Combine(proofDir,samplePhase+"-"+category+".csv"),rows.ConvertAll(v=>v.ToString("F3",CultureInfo.InvariantCulture)));
                rows.Sort();double sum=0;foreach(double r in rows)sum+=r;
                double At(double p)=>rows[(int)Math.Ceiling(p*rows.Count)-1];
                return $"{category} n={rows.Count} mean={F(sum/rows.Count)} p95={F(At(.95))} p99={F(At(.99))} max={F(At(1))}";
            }
            TraceLive($"phase={samplePhase} {Stats("frame",frameMS)} ge33={stalls} ge50={hangs} site_packets={received}");
            TraceLive($"{Stats("sectorBatch",sectorMS)} pending={workQueue.Count} peakSectors={sectorPeak}");
            TraceLive($"{Stats("mesh",tilesMS)} / {Stats("image",imageMS)} / {Stats("feed",feedMS)}");
        }
        IEnumerator WalkBenchmark()
        {
            TraceLive($"route v1 size={Screen.width}x{Screen.height} day={live.day} hero={live.hero}");
            yield return new WaitForSecondsRealtime(1.3f);
            if(live.speed==0)TapLive("Space");
            yield return AwaitLive(()=>live.speed==1,"unpause");
            freeCamera=false;distance=14.5f;pitch=55;yaw=0;
            yield return new WaitForSecondsRealtime(1);
            float from=live.a[0].x, traveled=0;
            BeginMeasure("walk");
            for(int leg=0;leg<4;leg++){
                string key=leg%2==0?"d":"a"; KeyLive(key,true);
                yield return new WaitForSecondsRealtime(1.64f);
                KeyLive(key,false);
                traveled=Math.Max(traveled,Math.Abs(live.a[0].x-from));TraceLive($"walk leg={leg} x={live.a[0].x} y={live.a[0].y} speed={live.speed} modal={live.modal}");
            }
            EndMeasure();
            freeCamera=true;distance=16.8f;pitch=61;pivot=new Vector3(37,.35f,-40.16f);
            yield return new WaitForSecondsRealtime(1.3f);
            BeginMeasure("orbit");
            double start=NowMS;
            while(NowMS-start<10000){
                float angle=(float)(NowMS-start)*.001f*Mathf.PI*.6f;
                yaw=38*Mathf.Sin(angle);pitch=55+14*Mathf.Cos(angle);
                pivot=new Vector3(37+10*Mathf.Sin(angle),.35f,-39-5*Mathf.Cos(angle));
                yield return null;
            }
            EndMeasure();
            TraceLive($"end day={live.day} speed={live.speed} modal={live.modal} hero={live.hero} ok={live.ok}");
            if(!live.ok||traveled<1){TraceLive("FAIL no motion or identity changed");Application.Quit(2);yield break;}
            TraceLive("PASS DONE");Application.Quit(0);
        }
    }
}
