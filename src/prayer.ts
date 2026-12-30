export interface PrayerTimes {
  Fajr:string; Sunrise:string; Dhuhr:string; Asr:string; Maghrib:string; Isha:string;
}
export interface PrayerDay {
  timings:PrayerTimes;
  date:string;
  city:string;
}
export const PRAYERS = [
  {key:'Fajr',label:'Subuh'}, {key:'Dhuhr',label:'Zuhur'}, {key:'Asr',label:'Asar'},
  {key:'Maghrib',label:'Magrib'}, {key:'Isha',label:'Isya'}
] as const;
export async function fetchPrayerDay(city:string,method:number,dayOffset=0):Promise<PrayerDay>{
  const date=new Date(); date.setDate(date.getDate()+dayOffset);
  const stamp=[date.getDate(),date.getMonth()+1,date.getFullYear()].map((v,i)=>i<2?String(v).padStart(2,'0'):String(v)).join('-');
  const url='https://api.aladhan.com/v1/timingsByCity/'+stamp+'?city='+encodeURIComponent(city)+'&country=Indonesia&method='+method;
  const response=await fetch(url,{signal:AbortSignal.timeout(12000),cache:'no-store'});
  if(!response.ok) throw new Error('Jadwal salat tidak dapat dimuat.');
  const payload=await response.json();
  if(payload.code!==200||!payload.data?.timings) throw new Error('Lokasi atau jadwal salat tidak ditemukan.');
  const raw=payload.data.timings;
  const time=(v:string)=>v.split(' ')[0].slice(0,5);
  return {timings:{Fajr:time(raw.Fajr),Sunrise:time(raw.Sunrise),Dhuhr:time(raw.Dhuhr),Asr:time(raw.Asr),Maghrib:time(raw.Maghrib),Isha:time(raw.Isha)},date:payload.data.date?.readable||stamp,city};
}
