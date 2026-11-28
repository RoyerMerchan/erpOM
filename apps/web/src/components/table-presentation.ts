export const tablePaginatorTemplate =
  'CurrentPageReport FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown';

export function tablePageReport(total?: number) {
  const label = total === 1 ? 'registro' : 'registros';
  return '{totalRecords} ' + label + ' · Página {currentPage} de {totalPages} · {rows} por página';
}
