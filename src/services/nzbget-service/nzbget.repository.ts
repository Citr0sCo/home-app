import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map, Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { NzbGetMapper } from './nzbget.mapper';
import { INzbGetStats } from './types/nzbget-stats.type';

@Injectable()
export class NzbGetRepository {

    private readonly _httpClient: HttpClient;

    constructor(httpClient: HttpClient) {
        this._httpClient = httpClient;
    }

    public getStats(identifier: string): Observable<INzbGetStats> {
        return this._httpClient.get(`${environment.apiBaseUrl}/api/nzbget/stats?identifier=${identifier}`)
            .pipe(map((response: any) => NzbGetMapper.mapStats(response)));
    }
}
