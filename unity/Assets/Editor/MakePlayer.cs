using System;
using System.IO;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;

namespace LingShu.PlayerTools
{
    public static class MakePlayer
    {
        public const string ScenePath="Assets/Scenes/Valley.unity";
        [MenuItem("LingShu/Open live valley")]
        public static void Open()
        {
            if(EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo())
                EditorSceneManager.OpenScene(ScenePath);
        }
        [MenuItem("LingShu/Build Windows player")]
        public static void Build()
        {
            PlayerSettings.companyName="LingShu";
            PlayerSettings.productName="LingShu Valley";
            PlayerSettings.defaultScreenWidth=1440;PlayerSettings.defaultScreenHeight=900;
            PlayerSettings.fullScreenMode=FullScreenMode.Windowed;
            PlayerSettings.resizableWindow=true;
            PlayerSettings.runInBackground=false;
            PlayerSettings.SetUseDefaultGraphicsAPIs(BuildTarget.StandaloneWindows64,false);
            PlayerSettings.SetGraphicsAPIs(BuildTarget.StandaloneWindows64,new[]{GraphicsDeviceType.Vulkan});
            PlayerSettings.SetScriptingBackend(UnityEditor.Build.NamedBuildTarget.Standalone,ScriptingImplementation.Mono2x);
            if(!LingShu.Game.Atlas.HasEarth)throw new Exception("Earth map not linked");
            string output="Build/Windows/LingShu.exe";
            Directory.CreateDirectory(Path.GetDirectoryName(output));
            AssetDatabase.SaveAssets();
            var result=BuildPipeline.BuildPlayer(new BuildPlayerOptions{
                scenes=new[]{ScenePath},locationPathName=output,target=BuildTarget.StandaloneWindows64,options=BuildOptions.None
            });
            if(result.summary.result!=BuildResult.Succeeded)throw new Exception("Player export: "+result.summary.result);
            Debug.Log("FIELD BUILD OK "+result.summary.totalSize+" bytes");
        }
    }
}
