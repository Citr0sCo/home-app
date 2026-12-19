import { IStat } from './stat.type';

export interface INodeStats {
    name: string;
    cpuUsage: IStat;
    memoryUsage: IStat;
}
