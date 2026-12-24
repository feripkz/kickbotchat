export const normalizeRewardRedemption = payload => {
  if (!payload || typeof payload !== 'object') return null;
  const candidates = [
    payload,
    payload.redemption,
    payload.reward,
    payload.rewardRedemption,
    payload.reward_redemption,
    payload.data?.redemption,
    payload.data?.reward,
    payload.data?.reward_redemption,
  ];
  for (const candidate of candidates) {
    if (!candidate || typeof candidate !== 'object') continue;
    const reward = candidate.reward || candidate;
    const id = candidate.reward_id ?? candidate.rewardId ?? candidate.reward?.id ?? candidate.reward?.reward_id
      ?? reward.id ?? reward.reward_id ?? reward.rewardId;
    const title = candidate.reward_title ?? candidate.rewardTitle ?? candidate.reward?.title ?? candidate.reward?.name
      ?? candidate.title ?? candidate.name ?? reward.title ?? reward.name;
    const redemptionId = candidate.redemption_id ?? candidate.redemptionId
      ?? candidate.reward_redemption_id ?? candidate.redemption?.id ?? candidate.id;
    if ((id !== undefined && id !== null && String(id).trim()) || (typeof title === 'string' && title.trim())) {
      return {
        id: String(id ?? '').trim(),
        title: String(title ?? '').trim(),
        redemptionId: String(redemptionId ?? '').trim(),
        raw: payload,
      };
    }
  }
  return null;
};

export const findRewardMapping = (mappings, redemption) => {
  if (!Array.isArray(mappings) || !redemption) return null;
  if (redemption.id) {
    const exactId = mappings.find(mapping => mapping.rewardId === redemption.id);
    if (exactId) return exactId;
  }
  if (redemption.title) {
    return mappings.find(mapping => mapping.rewardTitle?.toLocaleLowerCase() === redemption.title.toLocaleLowerCase()) || null;
  }
  return null;
};
