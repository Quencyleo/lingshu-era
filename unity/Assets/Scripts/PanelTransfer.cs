using System;
using System.Collections.Generic;
using System.IO;
using UnityEngine;

namespace LingShu.Field
{
    public sealed partial class ValleyGame
    {
#pragma warning disable 0649
        [Serializable] sealed class Glyph { public string key,data; }
        [Serializable] sealed class BeltItem { public string key,label,count; }
        [Serializable] sealed class GroundInfo
        {
            public BeltItem[] hot;
            public float hunger,sanity,qi,limit;
            public int openLetters;
            public string calendar,weather,zone,realm,prompt,notice,letter;
        }
#pragma warning restore 0649
        const int PanelWidth=1440,PanelHeight=900,RGBABytes=PanelWidth*PanelHeight*4;
        int panelStamp,paintedStamp=-1,rawFrames,packedFrames;
        byte[] recycled;
        bool rawPanel;
        double maxUpload;
        readonly Dictionary<string,Texture2D> glyphs=new Dictionary<string,Texture2D>();
        bool FieldHUD=>live!=null&&live.view=="field"&&live.bar!=null&&!live.modal;
        bool ShowPane=>!FieldHUD&&paneVersion>0&&live!=null&&live.panelId==paintedStamp;
        void KeepGlyph(string message)
        {
            var glyph=JsonUtility.FromJson<Glyph>(message);
            if(string.IsNullOrEmpty(glyph?.key)||string.IsNullOrEmpty(glyph.data)||glyph.data.Length>131072)return;
            if(!glyphs.TryGetValue(glyph.key,out var tex)){
                if(glyphs.Count>256){
                    foreach(var old in glyphs.Values)Destroy(old);
                    glyphs.Clear();
                }
                tex=new Texture2D(2,2,TextureFormat.RGBA32,false);
                glyphs.Add(glyph.key,tex);
            }
            if(tex.LoadImage(Convert.FromBase64String(glyph.data),false)){
                tex.filterMode=FilterMode.Point;tex.wrapMode=TextureWrapMode.Clamp;
            }
        }
        void ReceivePanel(BinaryReader reader,int type,int size)
        {
            bool raw=type==6||type==7;
            bool full=type==5||type==7||type==12;
            int stamp=0;
            if(type>=6){stamp=reader.ReadInt32();size-=4;}
            if(size<=0||raw&&size!=RGBABytes)throw new IOException("画面数据大小异常");
            byte[] buf=null;
            if(raw)lock(gate){buf=recycled;recycled=null;}
            if(buf==null)buf=new byte[size];
            int at=0;
            while(at<size){
                int n=reader.Read(buf,at,size-at);
                if(n==0)throw new EndOfStreamException();
                at+=n;
            }
            lock(gate){
                if(imageData!=null&&rawPanel)recycled=imageData;
                imageData=buf;photoLayer=full;rawPanel=raw;panelStamp=stamp;
            }
        }
        void UploadPanel(byte[] buf,bool raw,bool full,int stamp)
        {
            double at=NowMS;
            try{
                if(live!=null&&(FieldHUD||stamp<live.panelId))return;
                if(raw){
                    if(pane.width!=PanelWidth||pane.height!=PanelHeight||pane.format!=TextureFormat.RGBA32)
                        pane.Reinitialize(PanelWidth,PanelHeight,TextureFormat.RGBA32,false);
                    pane.LoadRawTextureData(buf);pane.Apply(false,false);rawFrames++;
                }else{
                    if(!pane.LoadImage(buf,false))return;
                    packedFrames++;
                }
                paintedStamp=stamp;classicPane=full;
                pane.filterMode=FilterMode.Bilinear;pane.wrapMode=TextureWrapMode.Clamp;
                paneVersion++;swaps++;
                double ms=NowMS-at;maxUpload=Math.Max(ms,maxUpload);
                if(sampling)imageMS.Add(ms);
            }finally{if(raw)lock(gate){recycled=buf;}}
        }
    }
}
