global using Enum = LingShu.Bridge.PortableEnum;

// Only for the portable game DLL. No additional runtime dependency in the desktop build.
namespace System.Runtime.CompilerServices { internal static class IsExternalInit { } }

namespace LingShu.Bridge
{
    internal static class PortableEnum
    {
        internal static bool IsDefined<T>(T value) where T : struct, System.Enum => System.Enum.IsDefined(typeof(T), value);
    }
}

namespace LingShu.Game
{
    internal static class PortableQuery
    {
        public static T? MinBy<T,K>(this IEnumerable<T> src, Func<T,K> key) => src.OrderBy(key).FirstOrDefault();
        public static T? MaxBy<T,K>(this IEnumerable<T> src, Func<T,K> key) => src.OrderByDescending(key).FirstOrDefault();
        public static T FirstOrDefault<T>(this IEnumerable<T> src,T fallback) => src.DefaultIfEmpty(fallback).First();
        public static T FirstOrDefault<T>(this IEnumerable<T> src,Func<T,bool> predicate,T fallback) => src.Where(predicate).DefaultIfEmpty(fallback).First();
    }
    // Four-way heap with stable child choice on equal terrain costs.
    internal sealed class PriorityQueue<T,K> where K:IComparable<K>
    {
        readonly List<(T value,K key)> items = [];
        public void Enqueue(T value,K key)
        {
            int child=items.Count;
            items.Add((value,key));
            while (child>0)
            {
                int parent=(child-1)/4;
                if(items[parent].key.CompareTo(key)<=0)break;
                items[child]=items[parent];child=parent;
            }
            items[child]=(value,key);
        }
        public bool TryDequeue(out T value,out K key)
        {
            if(items.Count==0) {value=default!;key=default!;return false;}
            (value,key)=items[0];
            var last=items[^1];items.RemoveAt(items.Count-1);
            if(items.Count==0)return true;
            int at=0;
            while(4*at+1<items.Count)
            {
                int child=4*at+1;
                for(int j=child+1;j<Math.Min(items.Count,at*4+5);j++)
                    if(items[j].key.CompareTo(items[child].key)<0)child=j;
                if(last.key.CompareTo(items[child].key)<=0)break;
                items[at]=items[child];at=child;
            }
            items[at]=last;return true;
        }
    }
}
