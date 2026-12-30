export interface NewsSource {
  id: string;
  name: string;
  url: string;
  local: boolean;
  enabled: boolean;
}
export interface NewsItem {
  id: string;
  title: string;
  link: string;
  description: string;
  date: string;
  source: string;
  local: boolean;
  image?: string;
}
export const DEFAULT_NEWS_SOURCES: NewsSource[] = [
  { id:'karimata', name:'Karimata FM', url:'https://karimatafm.net/feed/', local:true, enabled:true },
  { id:'portal-madura', name:'Portal Madura', url:'https://portalmadura.com/feed/', local:true, enabled:true },
  { id:'radar-madura', name:'Radar Madura', url:'https://radarmadura.jawapos.com/feed/', local:true, enabled:true },
  { id:'pamekasan-channel', name:'Pamekasan Channel', url:'https://pamekasanchannel.com/feed/', local:true, enabled:true },
  { id:'madura-post', name:'Madura Post', url:'https://madurapost.net/feed/', local:true, enabled:true },
  { id:'maduranet', name:'Maduranet', url:'https://maduranet.com/feed/', local:true, enabled:true },
  { id:'google-news', name:'Google News · Media nasional', url:'https://news.google.com/rss/search?q=(Pamekasan+OR+Sampang+OR+Bangkalan+OR+Sumenep+OR+Madura)&hl=id&gl=ID&ceid=ID:id', local:false, enabled:true }
];
const AREA_TERMS = ['madura','pamekasan','sampang','bangkalan','sumenep','pulau garam','pemekasan'];
const clean = (v: string) => { const el=document.createElement('div'); el.innerHTML=v; return (el.textContent||el.innerText||'').replace(/\s+/g,' ').trim(); };
export function isMaduraStory(item: {title:string;description:string}) {
  const value=(item.title+' '+item.description).toLocaleLowerCase('id-ID');
  return AREA_TERMS.some(term=>value.includes(term));
}
export async function fetchMaduraNews(sources: NewsSource[]): Promise<NewsItem[]> {
  const enabled=sources.filter(s=>s.enabled);
  const responses=await Promise.allSettled(enabled.map(async source=>{
    const endpoint='https://api.rss2json.com/v1/api.json?rss_url='+encodeURIComponent(source.url);
    const response=await fetch(endpoint,{signal:AbortSignal.timeout(15000),cache:'no-store'});
    if(!response.ok) throw new Error(source.name+' tidak merespons');
    const payload=await response.json() as {status?:string;items?:Array<{title?:string;link?:string;description?:string;content?:string;pubDate?:string;author?:string;thumbnail?:string;enclosure?:{link?:string}}>};
    if(payload.status!=='ok'||!Array.isArray(payload.items)) throw new Error(source.name+' tidak menyediakan RSS valid');
    return payload.items.map((item,index)=>({
      id:source.id+'-'+(item.link||item.title||index),
      title:clean(item.title||'Tanpa judul'),
      link:item.link||'',
      description:clean(item.description||item.content||'').slice(0,420),
      date:item.pubDate||'',
      source:source.local?source.name:(item.author||source.name),
      local:source.local,
      image:item.thumbnail||item.enclosure?.link
    })).filter(item=>item.title&&item.link&&isMaduraStory(item));
  }));
  const items=responses.flatMap((result)=>result.status==='fulfilled'?result.value:[]);
  const unique=new Map<string,NewsItem>();
  for(const item of items) if(!unique.has(item.link)) unique.set(item.link,item);
  return [...unique.values()].sort((a,b)=>Number(b.local)-Number(a.local)||Date.parse(b.date||'')-Date.parse(a.date||''));
}
