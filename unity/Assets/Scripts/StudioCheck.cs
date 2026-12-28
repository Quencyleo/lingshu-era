using System;
using System.Collections;
using UnityEngine;
using LingShu.Game;
using static LingShu.Game.Valley;

namespace LingShu.Field
{
    public sealed partial class ValleyGame
    {
        int checkAim=-1;
        IEnumerator StudioChecks(Action<bool,string> check,Func<string,IEnumerator> frame)
        {
            int pot=Pos(17,6),machine=Pos(25,6),hole=Pos(19,8);
            void Place(Block b,int i)=>Act(new Cmd(Op.Place,(int)b,i));
            var plan=Valley.StudioSite(true);
            Enter(Valley.StudioSite(false));RoomsMenu(true);StudioView();
            var grove=landscape;
            photo=false;tool=Block.Wall;checkAim=Pos(15,4);
            yield return frame("plots");
            check(guides.enabled&&ghost.enabled&&game.Tiles[checkAim].B==Block.None,"construction preview cannot change the tile");
            checkAim=-1;
            stroke=Pos(15,4);int wood=game.Pack[1];
            Place(Block.Wall,stroke);ContinueStroke(Pos(20,4));
            check(game.Pack[1]==wood-6 && game.Tiles[Pos(18,4)].B==Block.Wall,"fast wall drag interpolates and pays for all six cells");
            ClearHand();
            for(int i=0;i<plan.Tiles.Length;i++)
            {
                var t=plan.Tiles[i];
                if(i/W<4||i/W>8||i%W<15||i%W>27)continue;
                if(t.B.Boundary() && i!=hole&&game.Tiles[i].B==Block.None)Place(t.B,i);
                if(t.F==Base.Paver||t.F==Base.Plate)Place(t.F==Base.Paver?Block.Paver:Block.Plate,i);
            }
            check(game.Rooms[pot]==0&&game.RoomAt(machine)?.Holes==12,"placed individual walls, doors and floors, 12 unroofed cells");
            tool=Block.Panel;checkAim=Pos(24,6);
            yield return frame("construction");
            check(grove==landscape&&forest.Count>0,"building only re-bakes structures, trees stay in place");
            check(guides.enabled&&ghost.enabled&&game.RoomAt(machine).Holes==12,"roof guide leaves all 12 tiles uncovered");
            checkAim=-1;
            for(int i=0;i<plan.Tiles.Length;i++)
            {
                var t=plan.Tiles[i];
                if(t.F!=Base.Paver&&t.F!=Base.Plate)continue;
                if(t.B!=Block.None)Place(t.B,i);
                Place(t.F==Base.Paver?Block.Roof:Block.Panel,i);
            }
            ClearHand();
            check(game.Rate[pot]==2&&game.Rate[machine]==5,"open workshop boundary loses only its own specialty");
            yield return frame("gap");
            Place(Block.Wall,hole);
            check(game.Rate[pot]==4&&game.Rate[machine]==5,"closed studios: alchemy 2x industry 2.5x");
            yield return null;
            foreach(int site in new[]{pot,machine})
            {
                int actual=Pick(eye.WorldToScreenPoint(Pos3(site,.56f)));
                check(actual==site,"cursor picks production station "+site);
                Act(new Cmd(Op.Touch,-1,actual));
            }
            for(int j=0;j<40;j++)game.Advance();
            check(game.Tiles[pot].Work==161&&game.Tiles[machine].Work==201,"after 4 s, clock and actual batch work agree");
            messageUntil=0;checkAim=pot;yield return frame("rooms");checkAim=-1;
            photo=true; pitch=58;distance=14.35f;yaw=-9;
            yield return frame("interior");
            pitch=33;distance=15.2f;yaw=13;roofOverride=true;
            yield return frame("exterior");
            check(ceiling.gameObject.activeInHierarchy&&game.Rate[pot]==4&&game.Rate[machine]==5,"showing the roof never changes production");
            pitch=49;distance=7.5f;roofOverride=false;yaw=-18;pivot=new Vector3(17.5f,.4f,-6.15f);
            yield return frame("apothecary");
            yaw=19;pivot=new Vector3(24.5f,.4f,-6.15f);
            yield return frame("assembly");
            pitch=54;yaw=-162;distance=14.6f;pivot=new Vector3(21,.36f,-6.3f);
            yield return frame("reverse");
            photo=false;StudioView();
            Place(Block.Remove,hole);
            for(int j=0;j<20;j++)game.Advance();
            check(game.Tiles[pot].Work==201&&game.Tiles[machine].Work==301,"open wall changes live work without erasing progress");
            checkAim=pot;yield return frame("breach");checkAim=-1;
            Place(Block.Wall,hole);Place(Block.Skylight,Pos(23,7));
            check(game.Rate[machine]==2&&game.Rate[pot]==4,"removed roof tile disables only the industrial room");
            Place(Block.Panel,Pos(23,7));
            Enter(Valley.Read(game.Serialize()));RoomsMenu(true);
            check(game.Rate[pot]==4&&game.Rate[machine]==5&&game.Tiles[pot].Work==201,"reloading in-progress batches");
            for(int j=0;j<70;j++)game.Advance();
            check(game.Tiles[pot].Count==1&&game.Tiles[machine].Count==1,"both outputs ready after repairs");
            yield return frame("finish");
            Act(new Cmd(Op.Touch,-1,pot));Act(new Cmd(Op.Touch,-1,machine));
            check(game.Pills==1&&game.Cores==1,"collected pill and machine core from actual stations");
            yield return frame("products");
            // First evening in this same playable valley, including the day-one choice.
            for(int j=0;j<320;j++){if(game.Event!=null)Act(new Cmd(Op.Decide,0));game.Advance();}
            Act(new Cmd(Op.Touch,-1,pot));Act(new Cmd(Op.Touch,-1,machine));
            for(int j=0;j<18;j++)game.Advance();
            check(game.Clock>=Dark&&game.Tiles[pot].Work==73&&game.Tiles[machine].Work==91,"second batch runs after sunset in the original valley");
            photo=true;pitch=48;distance=13.15f;yaw=-6;pivot=new Vector3(21,.61f,-6.25f);
            yield return frame("night-work");
            check(motors.Count==2&&motors.TrueForAll(m=>m.light.enabled),"both task lights follow live work");
            pitch=33;distance=14.5f;roofOverride=true;
            yield return frame("night-roofs");
        }
    }
}
