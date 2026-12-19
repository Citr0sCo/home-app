import { IStatModel } from './stat-model.type';
import { INodeStats } from './node-stats.type';

export interface IStatResponse {
    stats: Array<IStatModel>;
    nodes?: Array<INodeStats>;

}