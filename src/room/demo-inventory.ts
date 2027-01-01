export function demoInventoryFilter(isDemo?: boolean | null) {
  return { isDemo: isDemo === true ? true : { $ne: true as const } };
}

export const matchingDemoInventory = {
  $eq: [{ $ifNull: ['$isDemo', false] }, '$$demoInventory'],
};
