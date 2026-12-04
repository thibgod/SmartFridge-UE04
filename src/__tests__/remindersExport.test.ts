import { planReminders, reminderKey, reminderTitle } from '@/features/shopping/remindersExport';
import type { ShoppingItem } from '@/types/shopping';

const item = (overrides: Partial<ShoppingItem>): ShoppingItem => ({
  id: 'i',
  name: 'Article',
  category: 'autre',
  quantity: '',
  checked: false,
  source: 'manual',
  addedAt: '2026-11-30T08:00:00.000Z',
  ...overrides,
});

describe('envoi de la liste de courses vers Rappels', () => {
  it('met la quantité entre parenthèses quand elle est connue', () => {
    expect(reminderTitle({ name: 'Pommes', quantity: '1 kg' })).toBe('Pommes (1 kg)');
    expect(reminderTitle({ name: 'Pain de mie', quantity: '  ' })).toBe('Pain de mie');
  });

  it('reconnaît un même article malgré la quantité, la casse et les accents', () => {
    expect(reminderKey('Crème fraîche (20 cl)')).toBe(reminderKey('creme fraiche'));
  });

  it('n’envoie que les articles à acheter, sans doublon avec la liste Rappels', () => {
    const plan = planReminders(
      [
        item({ name: 'Pommes', quantity: '1 kg' }),
        item({ name: 'Lait demi-écrémé', quantity: '2 l' }),
        item({ name: 'Café', checked: true }),
        item({ name: 'pommes' }),
        item({ name: '   ' }),
      ],
      ['Lait demi-écrémé (1 l)'],
    );
    expect(plan).toEqual({ toCreate: ['Pommes (1 kg)'], alreadyThere: 2 });
  });
});
