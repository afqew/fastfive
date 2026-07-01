const axios = require('axios');

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const CHAT_ID = process.env.TELEGRAM_CHAT_ID;
const API_URL = `https://api.telegram.org/bot${BOT_TOKEN}`;

async function sendMessage(text) {
  await axios.post(`${API_URL}/sendMessage`, {
    chat_id: CHAT_ID,
    text,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
  });
}

// 새 공고 목록을 텔레그램으로 전송
async function sendJobAlert(newJobs) {
  if (newJobs.length === 0) {
    await sendMessage('오늘은 새로운 공고가 없어요.');
    return;
  }

  // 최대 10개만 알림 (너무 길면 텔레그램 제한 걸림)
  const preview = newJobs.slice(0, 10);
  const more = newJobs.length > 10 ? `\n\n...외 ${newJobs.length - 10}개 더 있어요.` : '';

  const lines = preview.map(job => {
    const source = sourceLabel(job.source);
    const deadline = job.deadline ? ` | 마감 ${formatDate(job.deadline)}` : '';
    return `[${source}] <b>${job.company}</b> — ${job.title}\n${job.experience} | ${job.location}${deadline}\n<a href="${job.url}">공고 보기</a>`;
  });

  const header = `🏢 오늘 새 공고 <b>${newJobs.length}개</b>\n${'─'.repeat(20)}\n\n`;
  const body = lines.join('\n\n');
  const footer = `\n\n${'─'.repeat(20)}\n<a href="https://gujik-944ad.web.app">전체 보기</a>`;

  await sendMessage(header + body + more + footer);
}

function sourceLabel(source) {
  const map = { wanted: '원티드', saramin: '사람인', rocketpunch: '로켓펀치' };
  return map[source] || source;
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

module.exports = { sendJobAlert, sendMessage };
