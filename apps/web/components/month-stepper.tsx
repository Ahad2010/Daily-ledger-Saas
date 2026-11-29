'use client';
import {ChevronLeft,ChevronRight} from 'lucide-react';
import {dateLocale} from '@ledger/shared';
import {Select} from './ui/select';
const shift=(month:string,by:number)=>{const [y,m]=month.split('-').map(Number);const d=new Date(Date.UTC(y,m-1+by,1));return `${d.getUTCFullYear()}-${String(d.getUTCMonth()+1).padStart(2,'0')}`;};
export const monthLabel=(month:string)=>{const [y,m]=month.split('-').map(Number);return new Intl.DateTimeFormat(dateLocale(),{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(Date.UTC(y,m-1,1)));};
const monthsBetween=(a:string,b:string)=>{const [ya,ma]=a.split('-').map(Number),[yb,mb]=b.split('-').map(Number);return (yb-ya)*12+(mb-ma);};
// A month picker that looks the same in every browser (Firefox has no native month field) and steps with one tap on a phone.
export function MonthStepper({value,onChange,min,max}:{value:string;onChange:(month:string)=>void;min?:string;max?:string}){
 // The list runs from the first month that has data to the current month: nothing before that, and no month that has not started yet.
 const last=max&&max>=value?max:value,oldest=min&&min<=value?min:value;
 // A very long history keeps the newest 120 months (the oldest ones are the ones cut off).
 const first=monthsBetween(oldest,last)>119?shift(last,-119):oldest,count=monthsBetween(first,last)+1;
 const options=Array.from({length:count},(_,i)=>shift(first,i)).map(m=>({value:m,label:monthLabel(m)}));
 const atFirst=value<=first,atLast=value>=last;
 return <div className="month-control month-stepper" role="group" aria-label="Month"><button type="button" className="icon-button" aria-label="Month before" disabled={atFirst} onClick={()=>onChange(shift(value,-1))}><ChevronLeft size={17}/></button><Select label="Selected month" className="month-select" value={value} onChange={onChange} options={options}/><button type="button" className="icon-button" aria-label="Month after" disabled={atLast} onClick={()=>onChange(shift(value,1))}><ChevronRight size={17}/></button></div>;
}
