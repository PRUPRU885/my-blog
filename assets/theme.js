// 다크 모드 토글
(() => {
  const root = document.documentElement;
  const button = document.querySelector('.theme-toggle');
  const media = window.matchMedia('(prefers-color-scheme: dark)');

  /** 지금 화면에 적용된 테마 */
  const current = () => root.getAttribute('data-theme') || (media.matches ? 'dark' : 'light');

  const updateLabel = () => {
    if (!button) return;
    const label = current() === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환';
    button.setAttribute('aria-label', label);
    button.setAttribute('title', label);
  };

  button?.addEventListener('click', () => {
    const next = current() === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try {
      localStorage.setItem('theme', next);
    } catch (e) {
      // 저장소를 쓸 수 없어도 현재 페이지에서는 전환됨
    }
    updateLabel();
  });

  // 직접 선택하지 않았다면 OS 설정 변경을 따라감 (CSS가 처리, 라벨만 갱신)
  media.addEventListener('change', updateLabel);

  updateLabel();
})();
