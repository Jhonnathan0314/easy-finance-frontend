import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClient } from '../http/api-client';
import { PeriodQuery, periodQueryParams } from '../periods/period-query';

@Injectable({providedIn:'root'})
export class ExportsApiService {
  private readonly api=inject(ApiClient);
  download(accountId:number,module:string,year?:number,month?:number,period?:PeriodQuery):Observable<Blob> {
    return this.api.getBlob(`/accounts/${accountId}/exports/${module}${this.query(year,month,period)}`);
  }
  private query(year?:number,month?:number,period?:PeriodQuery):string { const p=new URLSearchParams(); if(year)p.set('year',String(year)); if(month)p.set('month',String(month)); if(year&&month){for(const [k,v] of Object.entries(periodQueryParams(period))){if(v!==undefined)p.set(k,String(v));}} const q=p.toString(); return q?`?${q}`:''; }
}
