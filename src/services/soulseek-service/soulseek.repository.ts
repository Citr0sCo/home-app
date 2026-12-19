import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map, Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { SoulseekMapper } from './soulseek.mapper';
import { ISoulseekStats } from './types/soulseek-stats.type';

@Injectable()
export class SoulseekRepository {

    private readonly _httpClient: HttpClient;

    constructor(httpClient: HttpClient) {
        this._httpClient = httpClient;
    }

    public getStats(identifier: string): Observable<ISoulseekStats> {
        return this._httpClient.get(`${environment.apiBaseUrl}/api/soulseek/stats?identifier=${identifier}`)
            .pipe(map((response: any) => SoulseekMapper.mapStats(response)));
    }
}
