import { ISoulseekStats } from './types/soulseek-stats.type';

export class SoulseekMapper {

    public static mapStats(payload: any): ISoulseekStats {
        return {
            identifier: payload.Identifier,
            downloadedBytes: payload.DownloadedBytes ?? 0,
            uploadedBytes: payload.UploadedBytes ?? 0,
            ratio: payload.Ratio ?? null
        };
    }

    public static mapActivities(payload: any): Array<ISoulseekStats> {
        return payload.Response?.Data?.Activities?.map((activity: any) => this.mapStats(activity)) ?? [];
    }
}
