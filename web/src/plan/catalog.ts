// Simple parametric furniture: every item is a box with typical dimensions
// (metres). The user can edit the size after placing it.
export interface CatalogEntry {
  id: string
  name: string
  category: 'Living' | 'Bedroom' | 'Kitchen' | 'Dining' | 'Bathroom' | 'Office'
  w: number
  d: number
  h: number
  color: string
}

export const catalog: CatalogEntry[] = [
  { id: 'sofa-3', name: 'Sofa (3 seats)', category: 'Living', w: 2.1, d: 0.9, h: 0.85, color: '#7d8fa6' },
  { id: 'sofa-2', name: 'Sofa (2 seats)', category: 'Living', w: 1.6, d: 0.9, h: 0.85, color: '#7d8fa6' },
  { id: 'armchair', name: 'Armchair', category: 'Living', w: 0.85, d: 0.85, h: 0.9, color: '#9aa9bc' },
  { id: 'coffee-table', name: 'Coffee table', category: 'Living', w: 1.1, d: 0.6, h: 0.4, color: '#b08a62' },
  { id: 'tv-unit', name: 'TV unit', category: 'Living', w: 1.6, d: 0.4, h: 0.5, color: '#5b5b5b' },
  { id: 'bookshelf', name: 'Bookshelf', category: 'Living', w: 0.8, d: 0.3, h: 1.9, color: '#c8a77e' },
  { id: 'bed-160', name: 'Double bed 160', category: 'Bedroom', w: 1.6, d: 2.0, h: 0.5, color: '#e3d5c3' },
  { id: 'bed-140', name: 'Double bed 140', category: 'Bedroom', w: 1.4, d: 1.9, h: 0.5, color: '#e3d5c3' },
  { id: 'bed-90', name: 'Single bed 90', category: 'Bedroom', w: 0.9, d: 1.9, h: 0.5, color: '#e3d5c3' },
  { id: 'nightstand', name: 'Nightstand', category: 'Bedroom', w: 0.45, d: 0.4, h: 0.5, color: '#b08a62' },
  { id: 'wardrobe', name: 'Wardrobe', category: 'Bedroom', w: 1.5, d: 0.6, h: 2.2, color: '#d9d4cc' },
  { id: 'dresser', name: 'Chest of drawers', category: 'Bedroom', w: 0.9, d: 0.5, h: 0.9, color: '#b08a62' },
  { id: 'kitchen-base', name: 'Kitchen base unit 60', category: 'Kitchen', w: 0.6, d: 0.6, h: 0.9, color: '#f1f1ef' },
  { id: 'kitchen-tall', name: 'Tall kitchen unit', category: 'Kitchen', w: 0.6, d: 0.6, h: 2.1, color: '#f1f1ef' },
  { id: 'fridge', name: 'Fridge', category: 'Kitchen', w: 0.6, d: 0.65, h: 1.85, color: '#cfd6dc' },
  { id: 'oven-hob', name: 'Cooker', category: 'Kitchen', w: 0.6, d: 0.6, h: 0.9, color: '#3c3c3c' },
  { id: 'sink-unit', name: 'Sink unit', category: 'Kitchen', w: 0.8, d: 0.6, h: 0.9, color: '#dfe6ea' },
  { id: 'island', name: 'Kitchen island', category: 'Kitchen', w: 1.4, d: 0.8, h: 0.9, color: '#e8e2d6' },
  { id: 'table-4', name: 'Dining table (4)', category: 'Dining', w: 1.2, d: 0.8, h: 0.75, color: '#a57c52' },
  { id: 'table-6', name: 'Dining table (6)', category: 'Dining', w: 1.8, d: 0.9, h: 0.75, color: '#a57c52' },
  { id: 'round-table', name: 'Round table', category: 'Dining', w: 1.0, d: 1.0, h: 0.75, color: '#a57c52' },
  { id: 'chair', name: 'Chair', category: 'Dining', w: 0.45, d: 0.5, h: 0.9, color: '#6f5a46' },
  { id: 'desk', name: 'Desk', category: 'Office', w: 1.2, d: 0.6, h: 0.75, color: '#c8a77e' },
  { id: 'office-chair', name: 'Office chair', category: 'Office', w: 0.6, d: 0.6, h: 1.1, color: '#333333' },
  { id: 'washing-machine', name: 'Washing machine', category: 'Bathroom', w: 0.6, d: 0.6, h: 0.85, color: '#f4f4f4' },
  { id: 'bathtub', name: 'Bathtub', category: 'Bathroom', w: 1.7, d: 0.75, h: 0.55, color: '#ffffff' },
  { id: 'shower', name: 'Shower tray', category: 'Bathroom', w: 0.9, d: 0.9, h: 0.1, color: '#ffffff' },
  { id: 'toilet', name: 'Toilet', category: 'Bathroom', w: 0.38, d: 0.65, h: 0.8, color: '#ffffff' },
  { id: 'washbasin', name: 'Washbasin unit', category: 'Bathroom', w: 0.6, d: 0.45, h: 0.85, color: '#ffffff' },
]
