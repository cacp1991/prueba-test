import { extractChartDataFromTable } from './stimulus-chart.component';

describe('extractChartDataFromTable', () => {
  it('parses Spanish thousands and excludes Total row and Total column for multi-series tables', () => {
    const result = extractChartDataFromTable(
      ['Año', 'Hidroeléctrica', 'Solar', 'Total'],
      [
        ['2021', '500', '40', '540'],
        ['2022', '520', '60', '580'],
        ['2023', '1.000', '120', '1.120'],
        ['Total', '2.020', '220', '2.240'],
      ],
    );

    expect(result).not.toBeNull();
    expect(result?.labels).toEqual(['2021', '2022', '2023']);
    expect(result?.datasets).toEqual([
      { label: 'Hidroeléctrica', data: [500, 520, 1000] },
      { label: 'Solar', data: [40, 60, 120] },
    ]);
  });

  it('preserves single numeric columns with Spanish decimal commas', () => {
    const result = extractChartDataFromTable(
      ['Año', 'Usuarios de internet (%)'],
      [
        ['2021', '65,0 %'],
        ['2022', '69,2 %'],
        ['2023', '73,5 %'],
      ],
    );

    expect(result).toEqual({
      labels: ['2021', '2022', '2023'],
      datasets: [{ label: 'Usuarios de internet (%)', data: [65, 69.2, 73.5] }],
    });
  });

  it('returns null for non-numeric tables or tables with fewer than 2 data rows', () => {
    expect(
      extractChartDataFromTable(
        ['Concepto', 'Descripción'],
        [
          ['Tesis', 'Idea central'],
          ['Antítesis', 'Postura contraria'],
        ],
      ),
    ).toBeNull();

    expect(extractChartDataFromTable(['Año', 'Valor'], [['2024', '100']])).toBeNull();
  });
});
