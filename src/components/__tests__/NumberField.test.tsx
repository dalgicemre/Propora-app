import { fireEvent, render, screen } from '@testing-library/react-native';

import { NumberField } from '@/components/ui';
import '@/i18n';

describe('NumberField', () => {
  it('stores a percentage as a fraction', async () => {
    const onChange = jest.fn();
    await render(<NumberField label="Rate" mode="percent" value={undefined} onChange={onChange} testID="rate" />);
    await fireEvent.changeText(screen.getByTestId('rate'), '6.5');
    expect(onChange).toHaveBeenLastCalledWith('0.065');
  });

  it('clears to undefined, not zero', async () => {
    const onChange = jest.fn();
    await render(<NumberField label="Price" value="100" onChange={onChange} testID="price" />);
    await fireEvent.changeText(screen.getByTestId('price'), '');
    expect(onChange).toHaveBeenLastCalledWith(undefined);
  });

  it('does not report invalid text as a number', async () => {
    const onChange = jest.fn();
    await render(<NumberField label="Price" value={undefined} onChange={onChange} testID="price" />);
    await fireEvent.changeText(screen.getByTestId('price'), 'abc');
    expect(onChange).not.toHaveBeenCalled();
  });
});
