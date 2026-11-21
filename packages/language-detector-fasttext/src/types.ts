// SPDX-License-Identifier: GPL-3.0-only

export type DetectionRequest = {
  id: number;
  text: string;
  threshold: number;
};

export type DetectionResponse = {
  id: number;
  language?: string;
};
