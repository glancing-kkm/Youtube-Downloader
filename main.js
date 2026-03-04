const form = document.getElementById('download-form');
const urlInput = document.getElementById('url');
const formatSelect = document.getElementById('format');
const qualitySelect = document.getElementById('quality');
const statusText = document.getElementById('status');
const downloadBtn = document.getElementById('download-btn');

function setStatus(message, type = 'idle') {
  statusText.textContent = message;
  statusText.className = `status ${type}`;
}

function parseFilenameFromDisposition(disposition) {
  if (!disposition) return 'downloaded-file';
  const match = disposition.match(/filename="?([^";]+)"?/i);
  return match?.[1] || 'downloaded-file';
}

function syncQualityState() {
  if (formatSelect.value === 'mp3') {
    qualitySelect.value = 'best';
    qualitySelect.disabled = true;
    return;
  }

  qualitySelect.disabled = false;
}

formatSelect.addEventListener('change', syncQualityState);
syncQualityState();

form.addEventListener('submit', async (event) => {
  event.preventDefault();

  const url = urlInput.value.trim();
  const format = formatSelect.value;
  const quality = qualitySelect.value;

  if (!url) {
    setStatus('URL을 입력해주세요.', 'error');
    return;
  }

  downloadBtn.disabled = true;
  setStatus('다운로드 파일을 준비 중입니다...', 'loading');

  try {
    const response = await fetch('/api/download', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ url, format, quality })
    });

    if (!response.ok) {
      let message = '다운로드에 실패했습니다.';
      try {
        const body = await response.json();
        if (body?.message) message = body.message;
      } catch {
        // Ignore JSON parse errors.
      }
      throw new Error(message);
    }

    const blob = await response.blob();
    const disposition = response.headers.get('content-disposition');
    const filename = parseFilenameFromDisposition(disposition);

    const downloadUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = downloadUrl;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(downloadUrl);

    setStatus('다운로드가 시작되었습니다.', 'success');
  } catch (err) {
    setStatus(err.message || '오류가 발생했습니다.', 'error');
  } finally {
    downloadBtn.disabled = false;
  }
});
