const config = require('../functions/src/config');
const { crawlNaver } = require('../functions/src/crawlers/naver');

async function crawlNaverLocal(runtimeConfig = config) {
  return crawlNaver(runtimeConfig);
}

module.exports = { crawlNaverLocal };
