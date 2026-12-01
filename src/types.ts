export interface Trait {
  id: string;
  name: { en: string; pt: string };
  minUnits: number;
  unique: boolean;
  emblem: boolean;
}

export interface Champion {
  id: string;
  name: { en: string; pt: string };
  cost: number;
  traits: string[];
  locked: boolean;
  unlock?: { en: string; pt: string };
  excluded: boolean;
  exclusiveWith?: string;
}

export interface CollabVariation {
  id: number;
  units: string[];
}

export interface SmeechData {
  release: string;
  generated: string;
  traits: Trait[];
  champions: Champion[];
  collab: CollabVariation[];
}
