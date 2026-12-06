import { IStat } from './stat.type';

export interface IStatModel {
    name: string;
    /** Docker nodes running it, for usage read through the docker proxies. */
    nodes?: Array<string>;
    stack?: string | null;
    /** For a whole stack: the containers its usage adds up. */
    members?: Array<string>;
    cpuUsage: IStat;
    memoryUsage: IStat;
    diskUsage: IStat;
}