import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map, Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { ContainerUsageMapper } from './container-usage.mapper';
import { IContainerUsageResponse } from './types/container-usage.type';

@Injectable()
export class ContainerUsageRepository {

    private readonly _httpClient: HttpClient;

    constructor(httpClient: HttpClient) {
        this._httpClient = httpClient;
    }

    public get(): Observable<IContainerUsageResponse> {
        return this._httpClient.get(`${environment.apiBaseUrl}/api/container-usage`)
            .pipe(map((response: any) => ContainerUsageMapper.map(response)));
    }
}
