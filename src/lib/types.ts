export type Category =
  | 'fruit'
  | 'vegetable'
  | 'herb'
  | 'meat'
  | 'seafood'
  | 'dairy'
  | 'bread'
  | 'breakfast'
  | 'sandwich'
  | 'soup'
  | 'salad'
  | 'dish'
  | 'side'
  | 'appetizer'
  | 'dessert'
  | 'drink'
  | 'snack'
  | 'condiment'
  | 'pantry'

export type Word = {
  id: string
  answer: string
  category: Category
  description: string
}

export type Mark = 'correct' | 'absent'

export type GameStatus = 'playing' | 'won' | 'lost'

export type SavedGame = {
  wordId: string
  budget: number
  guessesLeft: number
  found: string[]
  missed: string[]
  tried: string[]
  showCategory: boolean
  showDescription: boolean
  status: GameStatus
}

export type DayResult = {
  status: 'won' | 'lost'
  points: number
  counted: boolean
}

export const CATEGORY_LABEL: Record<Category, string> = {
  fruit: 'Fruit',
  vegetable: 'Vegetable',
  herb: 'Herb',
  meat: 'Meat',
  seafood: 'Seafood',
  dairy: 'Dairy',
  bread: 'Bread',
  breakfast: 'Breakfast',
  sandwich: 'Sandwich',
  soup: 'Soup',
  salad: 'Salad',
  dish: 'Dish',
  side: 'Side',
  appetizer: 'Appetizer',
  dessert: 'Dessert',
  drink: 'Drink',
  snack: 'Snack',
  condiment: 'Condiment',
  pantry: 'Pantry',
}
