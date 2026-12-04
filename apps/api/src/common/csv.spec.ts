import { escapeCsvCell, toCsv, type CsvColumn } from './csv';

interface Row {
  date: string;
  description: string;
  amount: string;
}

const cols: ReadonlyArray<CsvColumn<Row>> = [
  { header: 'Date', key: 'date' },
  { header: 'Description', key: 'description' },
  { header: 'Amount (KES)', key: 'amount', numeric: true },
];

describe('csv helpers', () => {
  it('escapes commas, double quotes, and newlines per RFC 4180', () => {
    expect(escapeCsvCell('Timber, 4x2 "grade A"\ndelivered')).toBe(
      '"Timber, 4x2 ""grade A""\ndelivered"',
    );
  });

  it('neutralises formula injection prefixes on non-numeric cells while preserving numeric cells', () => {
    expect(escapeCsvCell('=CMD|"/C calc"!A0')).toBe('"\'=CMD|""/C calc""!A0"');
    expect(escapeCsvCell('+254712345678')).toBe("'+254712345678");
    expect(escapeCsvCell('-100')).toBe("'-100");
    expect(escapeCsvCell('@SUM(A1:A2)')).toBe("'@SUM(A1:A2)");
    expect(escapeCsvCell('\tpayload')).toBe("'\tpayload");
    expect(escapeCsvCell('\rpayload')).toBe('"\'\rpayload"');

    // Numeric cells must NOT get prefixed with a single quote
    expect(escapeCsvCell('-1250.00', true)).toBe('-1250.00');
    expect(escapeCsvCell('1250.00', true)).toBe('1250.00');
  });

  it('formats full CSV table with CRLF endings', () => {
    const output = toCsv(cols, [
      { date: '2026-12-01', description: '=HYPERLINK("http://bad")', amount: '5000.00' },
      { date: '2026-12-02', description: 'Sand, ballast & cement', amount: '12500.00' },
    ]);

    expect(output).toBe(
      [
        'Date,Description,Amount (KES)',
        '2026-12-01,"\'=HYPERLINK(""http://bad"")",5000.00',
        '2026-12-02,"Sand, ballast & cement",12500.00',
      ].join('\r\n'),
    );
  });
});
