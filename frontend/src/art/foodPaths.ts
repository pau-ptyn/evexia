export const FOOD_KINDS = ['rice', 'meat', 'chicken', 'fish', 'egg', 'vegetables', 'noodles', 'soup', 'bread', 'fruit', 'drink', 'dessert', 'other'] as const
export type FoodKind = (typeof FOOD_KINDS)[number]
