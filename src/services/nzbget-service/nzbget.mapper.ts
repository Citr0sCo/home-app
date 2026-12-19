import { INzbGetStats } from './types/nzbget-stats.type';

export class NzbGetMapper {

    public static mapStats(payload: any): INzbGetStats {
        return {
            identifier: payload.Identifier,
            activeCount: payload.ActiveCount ?? 0,
            jobsLast30Days: payload.JobsLast30Days ?? 0,
            downloadedLast30Days: payload.DownloadedLast30Days ?? 0
        };
    }

    public static mapActivities(payload: any): Array<INzbGetStats> {
        return payload.Response?.Data?.Activities?.map((activity: any) => this.mapStats(activity)) ?? [];
    }
}
