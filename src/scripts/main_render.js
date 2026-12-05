/* ============================================================ MAIN RENDER */
function renderAll() {
  renderMenu();
  if (state.view !== 'sandbox' && state.view !== 'puzzle' && state.view !== 'project'
    && state.view !== 'puzzle-rush-game') return;
  renderHeader();
  renderSidebar();
  renderBottomBar();
  renderCanvas();
}
