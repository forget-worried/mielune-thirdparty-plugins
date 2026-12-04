// melune-multi-import v0.0.8 — 全源导入 · 多平台账号歌单迁入引擎 (melune-ext/v1)
// 定位：账号登录后读取本人歌单（含私人歌单、我喜欢、自建与收藏）点选迁入；也支持分享文本 / 链接 / 歌名清单 → 识别 → 匹配本机曲库 → 进队列。
// 支持：网易云音乐 / QQ音乐 / 汽水音乐 / Apple Music / 酷狗音乐 / 酷我音乐 / 波点音乐 / 咪咕音乐 / 番茄音乐(文本)
// v0.0.8：新增链接二维码（离线生成 SVG，手机扫码打开公开链接；不做扫码登录、不抓取账号）。
// v0.0.7：恢复账号歌单迁移定位，账号可读本人私人歌单与我喜欢；付费 / 会员曲目仅限本人已订阅、本就可播，不抓取不破解付费曲库。
// v0.0.6：解析结果先预览再导入（可勾选 / 删除 / 替换）；精确 / 模糊 / 未找到三档标注；默认排除 Live / DJ / 伴奏 / Remix 等版本（可勾选包含）；去重 + 分批进度；未匹配清单一键复制；导入历史仅存文本与结果。
// 匹配与写入引擎改编自 xhd2005/melune-plugins「歌单导入」(MIT License, Copyright Hayden Xue)
// 合规声明：所有请求均由设备直连以下公开域名，不经任何中转服务器：
//   music.163.com / c.y.qq.com / u.y.qq.com / api.qishui.com / music.apple.com /
//   amp-api.music.apple.com / www.kugou.com / mobilecdn.kugou.com /
//   nplserver.kuwo.cn / h5app.kuwo.cn / app.c.nf.migu.cn
// 登录凭证仅保存在本插件隔离沙箱 ext.data 内，绝不上传第三方。

const STORAGE_PREFS_KEY = 'prefs.v1';
const STORAGE_ACCOUNTS_KEY = 'accounts.v1';
const STORAGE_HISTORY_KEY = 'history.v1';
const STORAGE_CHECKPOINT_KEY = 'checkpoint.v1';
const STORAGE_APPLE_TOKEN_KEY = 'apple.token.v1';
//---------------------------------------------------------------------
//
// QR Code Generator for JavaScript
//
// Copyright (c) 2009 Kazuhiko Arase
//
// URL: http://www.d-project.com/
//
// Licensed under the MIT license:
//  http://www.opensource.org/licenses/mit-license.php
//
// The word 'QR Code' is registered trademark of
// DENSO WAVE INCORPORATED
//  http://www.denso-wave.com/qrcode/faqpatent-e.html
//
//---------------------------------------------------------------------

const qrcode = function(typeNumber, errorCorrectionLevel) {

  const PAD0 = 0xEC;
  const PAD1 = 0x11;

  let _typeNumber = typeNumber;
  const _errorCorrectionLevel = QRErrorCorrectionLevel[errorCorrectionLevel];
  let _modules = null;
  let _moduleCount = 0;
  let _dataCache = null;
  const _dataList = [];

  const _this = {};

  const makeImpl = function(test, maskPattern) {

    _moduleCount = _typeNumber * 4 + 17;
    _modules = function(moduleCount) {
      const modules = new Array(moduleCount);
      for (let row = 0; row < moduleCount; row += 1) {
        modules[row] = new Array(moduleCount);
        for (let col = 0; col < moduleCount; col += 1) {
          modules[row][col] = null;
        }
      }
      return modules;
    }(_moduleCount);

    setupPositionProbePattern(0, 0);
    setupPositionProbePattern(_moduleCount - 7, 0);
    setupPositionProbePattern(0, _moduleCount - 7);
    setupPositionAdjustPattern();
    setupTimingPattern();
    setupTypeInfo(test, maskPattern);

    if (_typeNumber >= 7) {
      setupTypeNumber(test);
    }

    if (_dataCache == null) {
      _dataCache = createData(_typeNumber, _errorCorrectionLevel, _dataList);
    }

    mapData(_dataCache, maskPattern);
  };

  const setupPositionProbePattern = function(row, col) {

    for (let r = -1; r <= 7; r += 1) {

      if (row + r <= -1 || _moduleCount <= row + r) continue;

      for (let c = -1; c <= 7; c += 1) {

        if (col + c <= -1 || _moduleCount <= col + c) continue;

        if ( (0 <= r && r <= 6 && (c == 0 || c == 6) )
            || (0 <= c && c <= 6 && (r == 0 || r == 6) )
            || (2 <= r && r <= 4 && 2 <= c && c <= 4) ) {
          _modules[row + r][col + c] = true;
        } else {
          _modules[row + r][col + c] = false;
        }
      }
    }
  };

  const getBestMaskPattern = function() {

    let minLostPoint = 0;
    let pattern = 0;

    for (let i = 0; i < 8; i += 1) {

      makeImpl(true, i);

      const lostPoint = QRUtil.getLostPoint(_this);

      if (i == 0 || minLostPoint > lostPoint) {
        minLostPoint = lostPoint;
        pattern = i;
      }
    }

    return pattern;
  };

  const setupTimingPattern = function() {

    for (let r = 8; r < _moduleCount - 8; r += 1) {
      if (_modules[r][6] != null) {
        continue;
      }
      _modules[r][6] = (r % 2 == 0);
    }

    for (let c = 8; c < _moduleCount - 8; c += 1) {
      if (_modules[6][c] != null) {
        continue;
      }
      _modules[6][c] = (c % 2 == 0);
    }
  };

  const setupPositionAdjustPattern = function() {

    const pos = QRUtil.getPatternPosition(_typeNumber);

    for (let i = 0; i < pos.length; i += 1) {

      for (let j = 0; j < pos.length; j += 1) {

        const row = pos[i];
        const col = pos[j];

        if (_modules[row][col] != null) {
          continue;
        }

        for (let r = -2; r <= 2; r += 1) {

          for (let c = -2; c <= 2; c += 1) {

            if (r == -2 || r == 2 || c == -2 || c == 2
                || (r == 0 && c == 0) ) {
              _modules[row + r][col + c] = true;
            } else {
              _modules[row + r][col + c] = false;
            }
          }
        }
      }
    }
  };

  const setupTypeNumber = function(test) {

    const bits = QRUtil.getBCHTypeNumber(_typeNumber);

    for (let i = 0; i < 18; i += 1) {
      const mod = (!test && ( (bits >> i) & 1) == 1);
      _modules[Math.floor(i / 3)][i % 3 + _moduleCount - 8 - 3] = mod;
    }

    for (let i = 0; i < 18; i += 1) {
      const mod = (!test && ( (bits >> i) & 1) == 1);
      _modules[i % 3 + _moduleCount - 8 - 3][Math.floor(i / 3)] = mod;
    }
  };

  const setupTypeInfo = function(test, maskPattern) {

    const data = (_errorCorrectionLevel << 3) | maskPattern;
    const bits = QRUtil.getBCHTypeInfo(data);

    // vertical
    for (let i = 0; i < 15; i += 1) {

      const mod = (!test && ( (bits >> i) & 1) == 1);

      if (i < 6) {
        _modules[i][8] = mod;
      } else if (i < 8) {
        _modules[i + 1][8] = mod;
      } else {
        _modules[_moduleCount - 15 + i][8] = mod;
      }
    }

    // horizontal
    for (let i = 0; i < 15; i += 1) {

      const mod = (!test && ( (bits >> i) & 1) == 1);

      if (i < 8) {
        _modules[8][_moduleCount - i - 1] = mod;
      } else if (i < 9) {
        _modules[8][15 - i - 1 + 1] = mod;
      } else {
        _modules[8][15 - i - 1] = mod;
      }
    }

    // fixed module
    _modules[_moduleCount - 8][8] = (!test);
  };

  const mapData = function(data, maskPattern) {

    let inc = -1;
    let row = _moduleCount - 1;
    let bitIndex = 7;
    let byteIndex = 0;
    const maskFunc = QRUtil.getMaskFunction(maskPattern);

    for (let col = _moduleCount - 1; col > 0; col -= 2) {

      if (col == 6) col -= 1;

      while (true) {

        for (let c = 0; c < 2; c += 1) {

          if (_modules[row][col - c] == null) {

            let dark = false;

            if (byteIndex < data.length) {
              dark = ( ( (data[byteIndex] >>> bitIndex) & 1) == 1);
            }

            const mask = maskFunc(row, col - c);

            if (mask) {
              dark = !dark;
            }

            _modules[row][col - c] = dark;
            bitIndex -= 1;

            if (bitIndex == -1) {
              byteIndex += 1;
              bitIndex = 7;
            }
          }
        }

        row += inc;

        if (row < 0 || _moduleCount <= row) {
          row -= inc;
          inc = -inc;
          break;
        }
      }
    }
  };

  const createBytes = function(buffer, rsBlocks) {

    let offset = 0;

    let maxDcCount = 0;
    let maxEcCount = 0;

    const dcdata = new Array(rsBlocks.length);
    const ecdata = new Array(rsBlocks.length);

    for (let r = 0; r < rsBlocks.length; r += 1) {

      const dcCount = rsBlocks[r].dataCount;
      const ecCount = rsBlocks[r].totalCount - dcCount;

      maxDcCount = Math.max(maxDcCount, dcCount);
      maxEcCount = Math.max(maxEcCount, ecCount);

      dcdata[r] = new Array(dcCount);

      for (let i = 0; i < dcdata[r].length; i += 1) {
        dcdata[r][i] = 0xff & buffer.getBuffer()[i + offset];
      }
      offset += dcCount;

      const rsPoly = QRUtil.getErrorCorrectPolynomial(ecCount);
      const rawPoly = qrPolynomial(dcdata[r], rsPoly.getLength() - 1);

      const modPoly = rawPoly.mod(rsPoly);
      ecdata[r] = new Array(rsPoly.getLength() - 1);
      for (let i = 0; i < ecdata[r].length; i += 1) {
        const modIndex = i + modPoly.getLength() - ecdata[r].length;
        ecdata[r][i] = (modIndex >= 0)? modPoly.getAt(modIndex) : 0;
      }
    }

    let totalCodeCount = 0;
    for (let i = 0; i < rsBlocks.length; i += 1) {
      totalCodeCount += rsBlocks[i].totalCount;
    }

    const data = new Array(totalCodeCount);
    let index = 0;

    for (let i = 0; i < maxDcCount; i += 1) {
      for (let r = 0; r < rsBlocks.length; r += 1) {
        if (i < dcdata[r].length) {
          data[index] = dcdata[r][i];
          index += 1;
        }
      }
    }

    for (let i = 0; i < maxEcCount; i += 1) {
      for (let r = 0; r < rsBlocks.length; r += 1) {
        if (i < ecdata[r].length) {
          data[index] = ecdata[r][i];
          index += 1;
        }
      }
    }

    return data;
  };

  const createData = function(typeNumber, errorCorrectionLevel, dataList) {

    const rsBlocks = QRRSBlock.getRSBlocks(typeNumber, errorCorrectionLevel);

    const buffer = qrBitBuffer();

    for (let i = 0; i < dataList.length; i += 1) {
      const data = dataList[i];
      buffer.put(data.getMode(), 4);
      buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
      data.write(buffer);
    }

    // calc num max data.
    let totalDataCount = 0;
    for (let i = 0; i < rsBlocks.length; i += 1) {
      totalDataCount += rsBlocks[i].dataCount;
    }

    if (buffer.getLengthInBits() > totalDataCount * 8) {
      throw 'code length overflow. ('
        + buffer.getLengthInBits()
        + '>'
        + totalDataCount * 8
        + ')';
    }

    // end code
    if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) {
      buffer.put(0, 4);
    }

    // padding
    while (buffer.getLengthInBits() % 8 != 0) {
      buffer.putBit(false);
    }

    // padding
    while (true) {

      if (buffer.getLengthInBits() >= totalDataCount * 8) {
        break;
      }
      buffer.put(PAD0, 8);

      if (buffer.getLengthInBits() >= totalDataCount * 8) {
        break;
      }
      buffer.put(PAD1, 8);
    }

    return createBytes(buffer, rsBlocks);
  };

  _this.addData = function(data, mode) {

    mode = mode || 'Byte';

    let newData = null;

    switch(mode) {
    case 'Numeric' :
      newData = qrNumber(data);
      break;
    case 'Alphanumeric' :
      newData = qrAlphaNum(data);
      break;
    case 'Byte' :
      newData = qr8BitByte(data);
      break;
    case 'Kanji' :
      newData = qrKanji(data);
      break;
    default :
      throw 'mode:' + mode;
    }

    _dataList.push(newData);
    _dataCache = null;
  };

  _this.isDark = function(row, col) {
    if (row < 0 || _moduleCount <= row || col < 0 || _moduleCount <= col) {
      throw row + ',' + col;
    }
    return _modules[row][col];
  };

  _this.getModuleCount = function() {
    return _moduleCount;
  };

  _this.make = function() {
    if (_typeNumber < 1) {
      let typeNumber = 1;

      for (; typeNumber < 40; typeNumber++) {
        const rsBlocks = QRRSBlock.getRSBlocks(typeNumber, _errorCorrectionLevel);
        const buffer = qrBitBuffer();

        for (let i = 0; i < _dataList.length; i++) {
          const data = _dataList[i];
          buffer.put(data.getMode(), 4);
          buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
          data.write(buffer);
        }

        let totalDataCount = 0;
        for (let i = 0; i < rsBlocks.length; i++) {
          totalDataCount += rsBlocks[i].dataCount;
        }

        if (buffer.getLengthInBits() <= totalDataCount * 8) {
          break;
        }
      }

      _typeNumber = typeNumber;
    }

    makeImpl(false, getBestMaskPattern() );
  };
  return _this;
};

const QRMode = {
  MODE_NUMBER :    1 << 0,
  MODE_ALPHA_NUM : 1 << 1,
  MODE_8BIT_BYTE : 1 << 2,
  MODE_KANJI :     1 << 3
};

//---------------------------------------------------------------------
// QRErrorCorrectionLevel
//---------------------------------------------------------------------

const QRErrorCorrectionLevel = {
  L : 1,
  M : 0,
  Q : 3,
  H : 2
};

//---------------------------------------------------------------------
// QRMaskPattern
//---------------------------------------------------------------------

const QRMaskPattern = {
  PATTERN000 : 0,
  PATTERN001 : 1,
  PATTERN010 : 2,
  PATTERN011 : 3,
  PATTERN100 : 4,
  PATTERN101 : 5,
  PATTERN110 : 6,
  PATTERN111 : 7
};

//---------------------------------------------------------------------
// QRUtil
//---------------------------------------------------------------------

const QRUtil = function() {

  const PATTERN_POSITION_TABLE = [
    [],
    [6, 18],
    [6, 22],
    [6, 26],
    [6, 30],
    [6, 34],
    [6, 22, 38],
    [6, 24, 42],
    [6, 26, 46],
    [6, 28, 50],
    [6, 30, 54],
    [6, 32, 58],
    [6, 34, 62],
    [6, 26, 46, 66],
    [6, 26, 48, 70],
    [6, 26, 50, 74],
    [6, 30, 54, 78],
    [6, 30, 56, 82],
    [6, 30, 58, 86],
    [6, 34, 62, 90],
    [6, 28, 50, 72, 94],
    [6, 26, 50, 74, 98],
    [6, 30, 54, 78, 102],
    [6, 28, 54, 80, 106],
    [6, 32, 58, 84, 110],
    [6, 30, 58, 86, 114],
    [6, 34, 62, 90, 118],
    [6, 26, 50, 74, 98, 122],
    [6, 30, 54, 78, 102, 126],
    [6, 26, 52, 78, 104, 130],
    [6, 30, 56, 82, 108, 134],
    [6, 34, 60, 86, 112, 138],
    [6, 30, 58, 86, 114, 142],
    [6, 34, 62, 90, 118, 146],
    [6, 30, 54, 78, 102, 126, 150],
    [6, 24, 50, 76, 102, 128, 154],
    [6, 28, 54, 80, 106, 132, 158],
    [6, 32, 58, 84, 110, 136, 162],
    [6, 26, 54, 82, 110, 138, 166],
    [6, 30, 58, 86, 114, 142, 170]
  ];
  const G15 = (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | (1 << 0);
  const G18 = (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | (1 << 0);
  const G15_MASK = (1 << 14) | (1 << 12) | (1 << 10) | (1 << 4) | (1 << 1);

  const _this = {};

  const getBCHDigit = function(data) {
    let digit = 0;
    while (data != 0) {
      digit += 1;
      data >>>= 1;
    }
    return digit;
  };

  _this.getBCHTypeInfo = function(data) {
    let d = data << 10;
    while (getBCHDigit(d) - getBCHDigit(G15) >= 0) {
      d ^= (G15 << (getBCHDigit(d) - getBCHDigit(G15) ) );
    }
    return ( (data << 10) | d) ^ G15_MASK;
  };

  _this.getBCHTypeNumber = function(data) {
    let d = data << 12;
    while (getBCHDigit(d) - getBCHDigit(G18) >= 0) {
      d ^= (G18 << (getBCHDigit(d) - getBCHDigit(G18) ) );
    }
    return (data << 12) | d;
  };

  _this.getPatternPosition = function(typeNumber) {
    return PATTERN_POSITION_TABLE[typeNumber - 1];
  };

  _this.getMaskFunction = function(maskPattern) {

    switch (maskPattern) {

    case QRMaskPattern.PATTERN000 :
      return function(i, j) { return (i + j) % 2 == 0; };
    case QRMaskPattern.PATTERN001 :
      return function(i, j) { return i % 2 == 0; };
    case QRMaskPattern.PATTERN010 :
      return function(i, j) { return j % 3 == 0; };
    case QRMaskPattern.PATTERN011 :
      return function(i, j) { return (i + j) % 3 == 0; };
    case QRMaskPattern.PATTERN100 :
      return function(i, j) { return (Math.floor(i / 2) + Math.floor(j / 3) ) % 2 == 0; };
    case QRMaskPattern.PATTERN101 :
      return function(i, j) { return (i * j) % 2 + (i * j) % 3 == 0; };
    case QRMaskPattern.PATTERN110 :
      return function(i, j) { return ( (i * j) % 2 + (i * j) % 3) % 2 == 0; };
    case QRMaskPattern.PATTERN111 :
      return function(i, j) { return ( (i * j) % 3 + (i + j) % 2) % 2 == 0; };

    default :
      throw 'bad maskPattern:' + maskPattern;
    }
  };

  _this.getErrorCorrectPolynomial = function(errorCorrectLength) {
    let a = qrPolynomial([1], 0);
    for (let i = 0; i < errorCorrectLength; i += 1) {
      a = a.multiply(qrPolynomial([1, QRMath.gexp(i)], 0) );
    }
    return a;
  };

  _this.getLengthInBits = function(mode, type) {

    if (1 <= type && type < 10) {

      // 1 - 9

      switch(mode) {
      case QRMode.MODE_NUMBER    : return 10;
      case QRMode.MODE_ALPHA_NUM : return 9;
      case QRMode.MODE_8BIT_BYTE : return 8;
      case QRMode.MODE_KANJI     : return 8;
      default :
        throw 'mode:' + mode;
      }

    } else if (type < 27) {

      // 10 - 26

      switch(mode) {
      case QRMode.MODE_NUMBER    : return 12;
      case QRMode.MODE_ALPHA_NUM : return 11;
      case QRMode.MODE_8BIT_BYTE : return 16;
      case QRMode.MODE_KANJI     : return 10;
      default :
        throw 'mode:' + mode;
      }

    } else if (type < 41) {

      // 27 - 40

      switch(mode) {
      case QRMode.MODE_NUMBER    : return 14;
      case QRMode.MODE_ALPHA_NUM : return 13;
      case QRMode.MODE_8BIT_BYTE : return 16;
      case QRMode.MODE_KANJI     : return 12;
      default :
        throw 'mode:' + mode;
      }

    } else {
      throw 'type:' + type;
    }
  };

  _this.getLostPoint = function(qrcode) {

    const moduleCount = qrcode.getModuleCount();

    let lostPoint = 0;

    // LEVEL1

    for (let row = 0; row < moduleCount; row += 1) {
      for (let col = 0; col < moduleCount; col += 1) {

        let sameCount = 0;
        const dark = qrcode.isDark(row, col);

        for (let r = -1; r <= 1; r += 1) {

          if (row + r < 0 || moduleCount <= row + r) {
            continue;
          }

          for (let c = -1; c <= 1; c += 1) {

            if (col + c < 0 || moduleCount <= col + c) {
              continue;
            }

            if (r == 0 && c == 0) {
              continue;
            }

            if (dark == qrcode.isDark(row + r, col + c) ) {
              sameCount += 1;
            }
          }
        }

        if (sameCount > 5) {
          lostPoint += (3 + sameCount - 5);
        }
      }
    };

    // LEVEL2

    for (let row = 0; row < moduleCount - 1; row += 1) {
      for (let col = 0; col < moduleCount - 1; col += 1) {
        let count = 0;
        if (qrcode.isDark(row, col) ) count += 1;
        if (qrcode.isDark(row + 1, col) ) count += 1;
        if (qrcode.isDark(row, col + 1) ) count += 1;
        if (qrcode.isDark(row + 1, col + 1) ) count += 1;
        if (count == 0 || count == 4) {
          lostPoint += 3;
        }
      }
    }

    // LEVEL3

    for (let row = 0; row < moduleCount; row += 1) {
      for (let col = 0; col < moduleCount - 6; col += 1) {
        if (qrcode.isDark(row, col)
            && !qrcode.isDark(row, col + 1)
            &&  qrcode.isDark(row, col + 2)
            &&  qrcode.isDark(row, col + 3)
            &&  qrcode.isDark(row, col + 4)
            && !qrcode.isDark(row, col + 5)
            &&  qrcode.isDark(row, col + 6) ) {
          lostPoint += 40;
        }
      }
    }

    for (let col = 0; col < moduleCount; col += 1) {
      for (let row = 0; row < moduleCount - 6; row += 1) {
        if (qrcode.isDark(row, col)
            && !qrcode.isDark(row + 1, col)
            &&  qrcode.isDark(row + 2, col)
            &&  qrcode.isDark(row + 3, col)
            &&  qrcode.isDark(row + 4, col)
            && !qrcode.isDark(row + 5, col)
            &&  qrcode.isDark(row + 6, col) ) {
          lostPoint += 40;
        }
      }
    }

    // LEVEL4

    let darkCount = 0;

    for (let col = 0; col < moduleCount; col += 1) {
      for (let row = 0; row < moduleCount; row += 1) {
        if (qrcode.isDark(row, col) ) {
          darkCount += 1;
        }
      }
    }

    const ratio = Math.abs(100 * darkCount / moduleCount / moduleCount - 50) / 5;
    lostPoint += ratio * 10;

    return lostPoint;
  };

  return _this;
}();

//---------------------------------------------------------------------
// QRMath
//---------------------------------------------------------------------

const QRMath = function() {

  const EXP_TABLE = new Array(256);
  const LOG_TABLE = new Array(256);

  // initialize tables
  for (let i = 0; i < 8; i += 1) {
    EXP_TABLE[i] = 1 << i;
  }
  for (let i = 8; i < 256; i += 1) {
    EXP_TABLE[i] = EXP_TABLE[i - 4]
      ^ EXP_TABLE[i - 5]
      ^ EXP_TABLE[i - 6]
      ^ EXP_TABLE[i - 8];
  }
  for (let i = 0; i < 255; i += 1) {
    LOG_TABLE[EXP_TABLE[i] ] = i;
  }

  const _this = {};

  _this.glog = function(n) {

    if (n < 1) {
      throw 'glog(' + n + ')';
    }

    return LOG_TABLE[n];
  };

  _this.gexp = function(n) {

    while (n < 0) {
      n += 255;
    }

    while (n >= 256) {
      n -= 255;
    }

    return EXP_TABLE[n];
  };

  return _this;
}();

//---------------------------------------------------------------------
// qrPolynomial
//---------------------------------------------------------------------

const qrPolynomial = function(num, shift) {

  if (typeof num.length == 'undefined') {
    throw num.length + '/' + shift;
  }

  const _num = function() {
    let offset = 0;
    while (offset < num.length && num[offset] == 0) {
      offset += 1;
    }
    const _num = new Array(num.length - offset + shift);
    for (let i = 0; i < num.length - offset; i += 1) {
      _num[i] = num[i + offset];
    }
    return _num;
  }();

  const _this = {};

  _this.getAt = function(index) {
    return _num[index];
  };

  _this.getLength = function() {
    return _num.length;
  };

  _this.multiply = function(e) {

    const num = new Array(_this.getLength() + e.getLength() - 1);

    for (let i = 0; i < _this.getLength(); i += 1) {
      for (let j = 0; j < e.getLength(); j += 1) {
        num[i + j] ^= QRMath.gexp(QRMath.glog(_this.getAt(i) ) + QRMath.glog(e.getAt(j) ) );
      }
    }

    return qrPolynomial(num, 0);
  };

  _this.mod = function(e) {

    if (_this.getLength() - e.getLength() < 0) {
      return _this;
    }

    const ratio = QRMath.glog(_this.getAt(0) ) - QRMath.glog(e.getAt(0) );

    const num = new Array(_this.getLength() );
    for (let i = 0; i < _this.getLength(); i += 1) {
      num[i] = _this.getAt(i);
    }

    for (let i = 0; i < e.getLength(); i += 1) {
      num[i] ^= QRMath.gexp(QRMath.glog(e.getAt(i) ) + ratio);
    }

    // recursive call
    return qrPolynomial(num, 0).mod(e);
  };

  return _this;
};

//---------------------------------------------------------------------
// QRRSBlock
//---------------------------------------------------------------------

const QRRSBlock = function() {

  const RS_BLOCK_TABLE = [

    // L
    // M
    // Q
    // H

    // 1
    [1, 26, 19],
    [1, 26, 16],
    [1, 26, 13],
    [1, 26, 9],

    // 2
    [1, 44, 34],
    [1, 44, 28],
    [1, 44, 22],
    [1, 44, 16],

    // 3
    [1, 70, 55],
    [1, 70, 44],
    [2, 35, 17],
    [2, 35, 13],

    // 4
    [1, 100, 80],
    [2, 50, 32],
    [2, 50, 24],
    [4, 25, 9],

    // 5
    [1, 134, 108],
    [2, 67, 43],
    [2, 33, 15, 2, 34, 16],
    [2, 33, 11, 2, 34, 12],

    // 6
    [2, 86, 68],
    [4, 43, 27],
    [4, 43, 19],
    [4, 43, 15],

    // 7
    [2, 98, 78],
    [4, 49, 31],
    [2, 32, 14, 4, 33, 15],
    [4, 39, 13, 1, 40, 14],

    // 8
    [2, 121, 97],
    [2, 60, 38, 2, 61, 39],
    [4, 40, 18, 2, 41, 19],
    [4, 40, 14, 2, 41, 15],

    // 9
    [2, 146, 116],
    [3, 58, 36, 2, 59, 37],
    [4, 36, 16, 4, 37, 17],
    [4, 36, 12, 4, 37, 13],

    // 10
    [2, 86, 68, 2, 87, 69],
    [4, 69, 43, 1, 70, 44],
    [6, 43, 19, 2, 44, 20],
    [6, 43, 15, 2, 44, 16],

    // 11
    [4, 101, 81],
    [1, 80, 50, 4, 81, 51],
    [4, 50, 22, 4, 51, 23],
    [3, 36, 12, 8, 37, 13],

    // 12
    [2, 116, 92, 2, 117, 93],
    [6, 58, 36, 2, 59, 37],
    [4, 46, 20, 6, 47, 21],
    [7, 42, 14, 4, 43, 15],

    // 13
    [4, 133, 107],
    [8, 59, 37, 1, 60, 38],
    [8, 44, 20, 4, 45, 21],
    [12, 33, 11, 4, 34, 12],

    // 14
    [3, 145, 115, 1, 146, 116],
    [4, 64, 40, 5, 65, 41],
    [11, 36, 16, 5, 37, 17],
    [11, 36, 12, 5, 37, 13],

    // 15
    [5, 109, 87, 1, 110, 88],
    [5, 65, 41, 5, 66, 42],
    [5, 54, 24, 7, 55, 25],
    [11, 36, 12, 7, 37, 13],

    // 16
    [5, 122, 98, 1, 123, 99],
    [7, 73, 45, 3, 74, 46],
    [15, 43, 19, 2, 44, 20],
    [3, 45, 15, 13, 46, 16],

    // 17
    [1, 135, 107, 5, 136, 108],
    [10, 74, 46, 1, 75, 47],
    [1, 50, 22, 15, 51, 23],
    [2, 42, 14, 17, 43, 15],

    // 18
    [5, 150, 120, 1, 151, 121],
    [9, 69, 43, 4, 70, 44],
    [17, 50, 22, 1, 51, 23],
    [2, 42, 14, 19, 43, 15],

    // 19
    [3, 141, 113, 4, 142, 114],
    [3, 70, 44, 11, 71, 45],
    [17, 47, 21, 4, 48, 22],
    [9, 39, 13, 16, 40, 14],

    // 20
    [3, 135, 107, 5, 136, 108],
    [3, 67, 41, 13, 68, 42],
    [15, 54, 24, 5, 55, 25],
    [15, 43, 15, 10, 44, 16],

    // 21
    [4, 144, 116, 4, 145, 117],
    [17, 68, 42],
    [17, 50, 22, 6, 51, 23],
    [19, 46, 16, 6, 47, 17],

    // 22
    [2, 139, 111, 7, 140, 112],
    [17, 74, 46],
    [7, 54, 24, 16, 55, 25],
    [34, 37, 13],

    // 23
    [4, 151, 121, 5, 152, 122],
    [4, 75, 47, 14, 76, 48],
    [11, 54, 24, 14, 55, 25],
    [16, 45, 15, 14, 46, 16],

    // 24
    [6, 147, 117, 4, 148, 118],
    [6, 73, 45, 14, 74, 46],
    [11, 54, 24, 16, 55, 25],
    [30, 46, 16, 2, 47, 17],

    // 25
    [8, 132, 106, 4, 133, 107],
    [8, 75, 47, 13, 76, 48],
    [7, 54, 24, 22, 55, 25],
    [22, 45, 15, 13, 46, 16],

    // 26
    [10, 142, 114, 2, 143, 115],
    [19, 74, 46, 4, 75, 47],
    [28, 50, 22, 6, 51, 23],
    [33, 46, 16, 4, 47, 17],

    // 27
    [8, 152, 122, 4, 153, 123],
    [22, 73, 45, 3, 74, 46],
    [8, 53, 23, 26, 54, 24],
    [12, 45, 15, 28, 46, 16],

    // 28
    [3, 147, 117, 10, 148, 118],
    [3, 73, 45, 23, 74, 46],
    [4, 54, 24, 31, 55, 25],
    [11, 45, 15, 31, 46, 16],

    // 29
    [7, 146, 116, 7, 147, 117],
    [21, 73, 45, 7, 74, 46],
    [1, 53, 23, 37, 54, 24],
    [19, 45, 15, 26, 46, 16],

    // 30
    [5, 145, 115, 10, 146, 116],
    [19, 75, 47, 10, 76, 48],
    [15, 54, 24, 25, 55, 25],
    [23, 45, 15, 25, 46, 16],

    // 31
    [13, 145, 115, 3, 146, 116],
    [2, 74, 46, 29, 75, 47],
    [42, 54, 24, 1, 55, 25],
    [23, 45, 15, 28, 46, 16],

    // 32
    [17, 145, 115],
    [10, 74, 46, 23, 75, 47],
    [10, 54, 24, 35, 55, 25],
    [19, 45, 15, 35, 46, 16],

    // 33
    [17, 145, 115, 1, 146, 116],
    [14, 74, 46, 21, 75, 47],
    [29, 54, 24, 19, 55, 25],
    [11, 45, 15, 46, 46, 16],

    // 34
    [13, 145, 115, 6, 146, 116],
    [14, 74, 46, 23, 75, 47],
    [44, 54, 24, 7, 55, 25],
    [59, 46, 16, 1, 47, 17],

    // 35
    [12, 151, 121, 7, 152, 122],
    [12, 75, 47, 26, 76, 48],
    [39, 54, 24, 14, 55, 25],
    [22, 45, 15, 41, 46, 16],

    // 36
    [6, 151, 121, 14, 152, 122],
    [6, 75, 47, 34, 76, 48],
    [46, 54, 24, 10, 55, 25],
    [2, 45, 15, 64, 46, 16],

    // 37
    [17, 152, 122, 4, 153, 123],
    [29, 74, 46, 14, 75, 47],
    [49, 54, 24, 10, 55, 25],
    [24, 45, 15, 46, 46, 16],

    // 38
    [4, 152, 122, 18, 153, 123],
    [13, 74, 46, 32, 75, 47],
    [48, 54, 24, 14, 55, 25],
    [42, 45, 15, 32, 46, 16],

    // 39
    [20, 147, 117, 4, 148, 118],
    [40, 75, 47, 7, 76, 48],
    [43, 54, 24, 22, 55, 25],
    [10, 45, 15, 67, 46, 16],

    // 40
    [19, 148, 118, 6, 149, 119],
    [18, 75, 47, 31, 76, 48],
    [34, 54, 24, 34, 55, 25],
    [20, 45, 15, 61, 46, 16]
  ];

  const qrRSBlock = function(totalCount, dataCount) {
    const _this = {};
    _this.totalCount = totalCount;
    _this.dataCount = dataCount;
    return _this;
  };

  const _this = {};

  const getRsBlockTable = function(typeNumber, errorCorrectionLevel) {

    switch(errorCorrectionLevel) {
    case QRErrorCorrectionLevel.L :
      return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 0];
    case QRErrorCorrectionLevel.M :
      return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 1];
    case QRErrorCorrectionLevel.Q :
      return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 2];
    case QRErrorCorrectionLevel.H :
      return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 3];
    default :
      return undefined;
    }
  };

  _this.getRSBlocks = function(typeNumber, errorCorrectionLevel) {

    const rsBlock = getRsBlockTable(typeNumber, errorCorrectionLevel);

    if (typeof rsBlock == 'undefined') {
      throw 'bad rs block @ typeNumber:' + typeNumber +
          '/errorCorrectionLevel:' + errorCorrectionLevel;
    }

    const length = rsBlock.length / 3;

    const list = [];

    for (let i = 0; i < length; i += 1) {

      const count = rsBlock[i * 3 + 0];
      const totalCount = rsBlock[i * 3 + 1];
      const dataCount = rsBlock[i * 3 + 2];

      for (let j = 0; j < count; j += 1) {
        list.push(qrRSBlock(totalCount, dataCount) );
      }
    }

    return list;
  };

  return _this;
}();

//---------------------------------------------------------------------
// qrBitBuffer
//---------------------------------------------------------------------

const qrBitBuffer = function() {

  const _buffer = [];
  let _length = 0;

  const _this = {};

  _this.getBuffer = function() {
    return _buffer;
  };

  _this.getAt = function(index) {
    const bufIndex = Math.floor(index / 8);
    return ( (_buffer[bufIndex] >>> (7 - index % 8) ) & 1) == 1;
  };

  _this.put = function(num, length) {
    for (let i = 0; i < length; i += 1) {
      _this.putBit( ( (num >>> (length - i - 1) ) & 1) == 1);
    }
  };

  _this.getLengthInBits = function() {
    return _length;
  };

  _this.putBit = function(bit) {

    const bufIndex = Math.floor(_length / 8);
    if (_buffer.length <= bufIndex) {
      _buffer.push(0);
    }

    if (bit) {
      _buffer[bufIndex] |= (0x80 >>> (_length % 8) );
    }

    _length += 1;
  };

  return _this;
};

//---------------------------------------------------------------------
// qrNumber
//---------------------------------------------------------------------

const qrNumber = function(data) {

  const _mode = QRMode.MODE_NUMBER;
  const _data = data;

  const _this = {};

  _this.getMode = function() {
    return _mode;
  };

  _this.getLength = function(buffer) {
    return _data.length;
  };

  _this.write = function(buffer) {

    const data = _data;

    let i = 0;

    while (i + 2 < data.length) {
      buffer.put(strToNum(data.substring(i, i + 3) ), 10);
      i += 3;
    }

    if (i < data.length) {
      if (data.length - i == 1) {
        buffer.put(strToNum(data.substring(i, i + 1) ), 4);
      } else if (data.length - i == 2) {
        buffer.put(strToNum(data.substring(i, i + 2) ), 7);
      }
    }
  };

  const strToNum = function(s) {
    let num = 0;
    for (let i = 0; i < s.length; i += 1) {
      num = num * 10 + chatToNum(s.charAt(i) );
    }
    return num;
  };

  const chatToNum = function(c) {
    if ('0' <= c && c <= '9') {
      return c.charCodeAt(0) - '0'.charCodeAt(0);
    }
    throw 'illegal char :' + c;
  };

  return _this;
};

//---------------------------------------------------------------------
// qrAlphaNum
//---------------------------------------------------------------------

const qrAlphaNum = function(data) {

  const _mode = QRMode.MODE_ALPHA_NUM;
  const _data = data;

  const _this = {};

  _this.getMode = function() {
    return _mode;
  };

  _this.getLength = function(buffer) {
    return _data.length;
  };

  _this.write = function(buffer) {

    const s = _data;

    let i = 0;

    while (i + 1 < s.length) {
      buffer.put(
        getCode(s.charAt(i) ) * 45 +
        getCode(s.charAt(i + 1) ), 11);
      i += 2;
    }

    if (i < s.length) {
      buffer.put(getCode(s.charAt(i) ), 6);
    }
  };

  const getCode = function(c) {

    if ('0' <= c && c <= '9') {
      return c.charCodeAt(0) - '0'.charCodeAt(0);
    } else if ('A' <= c && c <= 'Z') {
      return c.charCodeAt(0) - 'A'.charCodeAt(0) + 10;
    } else {
      switch (c) {
      case '\u0020' : return 36;
      case '$' : return 37;
      case '%' : return 38;
      case '*' : return 39;
      case '+' : return 40;
      case '-' : return 41;
      case '.' : return 42;
      case '/' : return 43;
      case ':' : return 44;
      default :
        throw 'illegal char :' + c;
      }
    }
  };

  return _this;
};

//---------------------------------------------------------------------
// qr8BitByte
//---------------------------------------------------------------------

const qr8BitByte = function(data) {

  const _mode = QRMode.MODE_8BIT_BYTE;
  const _data = data;
  const _bytes = qrcode.stringToBytes(data);

  const _this = {};

  _this.getMode = function() {
    return _mode;
  };

  _this.getLength = function(buffer) {
    return _bytes.length;
  };

  _this.write = function(buffer) {
    for (let i = 0; i < _bytes.length; i += 1) {
      buffer.put(_bytes[i], 8);
    }
  };

  return _this;
};

//---------------------------------------------------------------------
// qrKanji
//---------------------------------------------------------------------

const qrKanji = function(data) {

  const _mode = QRMode.MODE_KANJI;
  const _data = data;

  const stringToBytes = qrcode.stringToBytes;
  !function(c, code) {
    // self test for sjis support.
    const test = stringToBytes(c);
    if (test.length != 2 || ( (test[0] << 8) | test[1]) != code) {
      throw 'sjis not supported.';
    }
  }('\u53cb', 0x9746);

  const _bytes = stringToBytes(data);

  const _this = {};

  _this.getMode = function() {
    return _mode;
  };

  _this.getLength = function(buffer) {
    return ~~(_bytes.length / 2);
  };

  _this.write = function(buffer) {

    const data = _bytes;

    let i = 0;

    while (i + 1 < data.length) {

      let c = ( (0xff & data[i]) << 8) | (0xff & data[i + 1]);

      if (0x8140 <= c && c <= 0x9FFC) {
        c -= 0x8140;
      } else if (0xE040 <= c && c <= 0xEBBF) {
        c -= 0xC140;
      } else {
        throw 'illegal char at ' + (i + 1) + '/' + c;
      }

      c = ( (c >>> 8) & 0xff) * 0xC0 + (c & 0xff);

      buffer.put(c, 13);

      i += 2;
    }

    if (i < data.length) {
      throw 'illegal char at ' + (i + 1);
    }
  };

  return _this;
};


qrcode.stringToBytes = function (s) {
  const utf8 = [];
  for (let i = 0; i < s.length; i += 1) {
    const cc = s.charCodeAt(i);
    if (cc < 0x80) utf8.push(cc);
    else if (cc < 0x800) {
      utf8.push(0xc0 | (cc >> 6), 0x80 | (cc & 0x3f));
    } else if (cc < 0xd800 || cc >= 0xe000) {
      utf8.push(0xe0 | (cc >> 12), 0x80 | ((cc >> 6) & 0x3f), 0x80 | (cc & 0x3f));
    } else {
      i += 1;
      const cp = 0x10000 + (((cc & 0x3ff) << 10) | (s.charCodeAt(i) & 0x3ff));
      utf8.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    }
  }
  return utf8;
};

const qrFactory = qrcode;


const MAX_IMPORT_TRACKS = 2000;
const PREVIEW_PAGE_SIZE = 50;
const CHECKPOINT_INTERVAL = 25;
const WRITE_BATCH_SIZE = 30;
const MAX_ACCOUNT_PLAYLISTS = 300;

const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const MOBILE_UA =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8 Pro) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36';
const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1';
const LUNA_UA = 'LunaPC/3.5.2(412998333)';

const VERSION_PENALTY_RE =
  /\b(dj|remix|live|karaoke|instrumental|cover|mashup)\b|伴奏|纯音乐|翻唱|铃声|串烧|慢摇|电音|现场版|吉他版|钢琴版/i;
const PLAYLIST_CAPACITY_ERROR_RE = /上限|已满|最多|超过|limit|max\s*(?:track|song|size|count)|exceed|full|overflow/i;

const PLATFORM_META = {
  netease: {
    label: '网易云',
    glyph: '云',
    full: '网易云音乐',
    mode: 'account',
    tone: 'rose',
    color: '#C20C0C',
    gradient: 'linear-gradient(135deg, #E63946, #C20C0C)',
    phoneFriendly: true,
    loginUrl: 'https://music.163.com/',
    cookieFields: ['MUSIC_U'],
    cookieHint: '在手机浏览器打开 music.163.com → 用手机号/微信/QQ 登录 → 复制整串 Cookie 粘贴（插件会自动提取 MUSIC_U）',
    phoneHint: '手机浏览器登录 music.163.com 后，用支持 Cookie 导出的浏览器插件或网页控制台复制整串 Cookie 粘贴；也可以直接粘贴公开歌单链接 / 163cn.tv 短链 / 歌单 ID，免登录导入。',
    linkPlaceholder: '也可不登录：粘贴公开歌单链接 / 163cn.tv 短链 / 歌单 ID',
  },
  qq: {
    label: 'QQ音乐',
    glyph: 'Q',
    full: 'QQ 音乐',
    mode: 'account',
    tone: 'emerald',
    color: '#31C27C',
    gradient: 'linear-gradient(135deg, #3FD68F, #1FB46B)',
    phoneFriendly: true,
    loginUrl: 'https://y.qq.com/',
    cookieFields: ['uin', 'qm_keyst', 'qqmusic_key'],
    cookieHint: '在手机浏览器打开 y.qq.com 登录 → 复制整串 Cookie 直接粘贴，插件会自动拆出 uin 与 qm_keyst（也接受 uin=xxx; qm_keyst=xxx）',
    phoneHint: '手机浏览器登录 y.qq.com 后，点【我的音乐】让歌单加载出来，再取整串 Cookie 粘贴最稳；也可直接粘贴公开歌单链接或歌单 ID 免登录导入。',
    linkPlaceholder: '也可不登录：粘贴公开歌单链接或歌单 ID',
  },
  qishui: {
    label: '汽水',
    glyph: '汽',
    full: '汽水音乐',
    mode: 'account',
    tone: 'indigo',
    color: '#3370FF',
    gradient: 'linear-gradient(135deg, #5B8CFF, #2F5FE0)',
    phoneFriendly: false,
    loginUrl: 'https://music.douyin.com/',
    cookieFields: ['sessionid'],
    cookieHint: '登录汽水音乐网页版 / PC 客户端后，复制整串 Cookie 粘贴（插件会自动提取 sessionid）',
    phoneHint: '汽水网页版在手机浏览器较难直接登录取 Cookie：建议在电脑浏览器登录后复制整串 Cookie 回贴；手机端也可改用其他支持链接导入的平台。',
    linkPlaceholder: '',
  },
  apple: {
    label: 'Apple',
    glyph: 'A',
    full: 'Apple Music',
    mode: 'account',
    tone: 'accent',
    color: '#FA2D48',
    gradient: 'linear-gradient(135deg, #FF6B81, #FA2D48)',
    phoneFriendly: false,
    loginUrl: 'https://music.apple.com/',
    cookieFields: ['media-user-token'],
    cookieHint: '登录 music.apple.com 后复制整串 Cookie 粘贴（插件会自动提取 media-user-token，访问令牌自动获取）',
    phoneHint: 'Apple Music 网页令牌在手机上较难获取：建议用电脑浏览器登录 music.apple.com 导出整串 Cookie 再回贴；手机端暂不支持免登录链接导入。',
    linkPlaceholder: '',
  },
  kugou: {
    label: '酷狗',
    glyph: 'K',
    full: '酷狗音乐',
    mode: 'host',
    tone: 'accent',
    color: '#1DB0FF',
    gradient: 'linear-gradient(135deg, #4CC3FF, #0E94E0)',
    phoneFriendly: true,
    loginUrl: 'https://www.kugou.com/',
    cookieFields: [],
    cookieHint: '',
    phoneHint: '',
    linkPlaceholder: '粘贴酷狗歌单链接（www.kugou.com/songlist/gcid_… 或 /yy/special/single/….html）',
  },
  kuwo: {
    label: '酷我',
    glyph: '酷',
    full: '酷我音乐',
    mode: 'link',
    tone: 'accent',
    color: '#FFB200',
    gradient: 'linear-gradient(135deg, #FFCE4D, #F29E00)',
    phoneFriendly: true,
    loginUrl: 'https://www.kuwo.cn/',
    cookieFields: [],
    cookieHint: '',
    phoneHint: '',
    linkPlaceholder: '粘贴酷我歌单链接（kuwo.cn/playlist_detail/…）或纯数字歌单 ID',
  },
  bodian: {
    label: '波点',
    glyph: '波',
    full: '波点音乐',
    mode: 'link',
    tone: 'rose',
    color: '#FF5C8A',
    gradient: 'linear-gradient(135deg, #FF8FB0, #E83E72)',
    phoneFriendly: true,
    loginUrl: 'https://h5app.kuwo.cn/m/bodian/',
    cookieFields: [],
    cookieHint: '',
    phoneHint: '',
    linkPlaceholder: '粘贴波点音乐分享歌单链接（h5app.kuwo.cn/m/bodian/collection.html?playlistId=…）或歌单 ID',
  },
  migu: {
    label: '咪咕',
    glyph: '咪',
    full: '咪咕音乐',
    mode: 'link',
    tone: 'emerald',
    color: '#00A870',
    gradient: 'linear-gradient(135deg, #2BC995, #00905F)',
    phoneFriendly: true,
    loginUrl: 'https://music.migu.cn/',
    cookieFields: [],
    cookieHint: '',
    phoneHint: '',
    linkPlaceholder: '粘贴咪咕歌单链接（music.migu.cn/…playlist…id=…）或纯数字歌单 ID',
  },
  fanqie: {
    label: '番茄',
    glyph: '番',
    full: '番茄音乐',
    mode: 'text',
    tone: 'rose',
    color: '#FF6A00',
    gradient: 'linear-gradient(135deg, #FF9A4D, #F26A00)',
    phoneFriendly: true,
    loginUrl: 'https://fanqienovel.com/',
    cookieFields: [],
    cookieHint: '',
    phoneHint: '',
    linkPlaceholder: '',
  },
};
const PLATFORM_ORDER = ['netease', 'qq', 'qishui', 'apple', 'kugou', 'kuwo', 'bodian', 'migu', 'fanqie'];

// 各音乐来源对应的 Lucide 开源线性图标（24 viewBox，内嵌 SVG data-URI 离线渲染）
const PLAT_ICONS = {
  netease: '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9" />',
  qq: '<path d="M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719" />',
  qishui: '<path d="m6 8 1.75 12.28a2 2 0 0 0 2 1.72h4.54a2 2 0 0 0 2-1.72L18 8" /><path d="M5 8h14" /><path d="M7 15a6.47 6.47 0 0 1 5 0 6.47 6.47 0 0 0 5 0" /><path d="m12 8 1-6h2" />',
  apple: '<path d="M12 6.528V3a1 1 0 0 1 1-1" /><path d="M18.237 21A15 15 0 0 0 22 11a6 6 0 0 0-10-4.472A6 6 0 0 0 2 11a15.1 15.1 0 0 0 3.763 10 3 3 0 0 0 3.648.648 5.5 5.5 0 0 1 5.178 0A3 3 0 0 0 18.237 21" />',
  kugou: '<path d="M11.25 16.25h1.5L12 17z" /><path d="M16 14v.5" /><path d="M4.42 11.247A13.2 13.2 0 0 0 4 14.556C4 18.728 7.582 21 12 21s8-2.272 8-6.444a11.7 11.7 0 0 0-.493-3.309" /><path d="M8 14v.5" /><path d="M8.5 8.5c-.384 1.05-1.083 2.028-2.344 2.5-1.931.722-3.576-.297-3.656-1-.113-.994 1.177-6.53 4-7 1.923-.321 3.651.845 3.651 2.235A7.5 7.5 0 0 1 14 5.277c0-1.39 1.844-2.598 3.767-2.277 2.823.47 4.113 6.006 4 7-.08.703-1.725 1.722-3.656 1-1.261-.472-1.855-1.45-2.239-2.5" />',
  kuwo: '<path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3" />',
  bodian: '<circle cx="12" cy="12" r="1" /><circle cx="12" cy="12" r="10" />',
  migu: '<path d="M4.9 16.1C1 12.2 1 5.8 4.9 1.9" /><path d="M7.8 4.7a6.14 6.14 0 0 0-.8 7.5" /><circle cx="12" cy="9" r="2" /><path d="M16.2 4.8c2 2 2.26 5.11.8 7.47" /><path d="M19.1 1.9a9.96 9.96 0 0 1 0 14.1" /><path d="M9.5 18h5" /><path d="m8 22 4-11 4 11" />',
  fanqie: '<path d="M21.66 17.67a1.08 1.08 0 0 1-.04 1.6A12 12 0 0 1 4.73 2.38a1.1 1.1 0 0 1 1.61-.04z" /><path d="M19.65 15.66A8 8 0 0 1 8.35 4.34" /><path d="m14 10-5.5 5.5" /><path d="M14 17.85V10H6.15" />',
};

function platformStops(meta) {
  const hex = String(meta.gradient || '').match(/#[0-9A-Fa-f]{6}/g) || [];
  return hex.length >= 2 ? [hex[0], hex[1]] : [meta.color, meta.color];
}

// 来源圆形图标：平台渐变底 + 白色线性图标；选中时外圈双层蓝色光圈提示
function platformIconUri(pid, meta, active) {
  const [c1, c2] = platformStops(meta);
  const inner = PLAT_ICONS[pid] || '<circle cx="12" cy="12" r="6" />';
  const ring = active
    ? '<circle cx="12" cy="12" r="11.4" fill="none" stroke="#5B8DEF" stroke-width="2.2" opacity="0.3"/>' +
      '<circle cx="12" cy="12" r="10.1" fill="none" stroke="#8FB4FF" stroke-width="1.6" opacity="0.95"/>'
    : '';
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">' +
    '<defs><linearGradient id="pg" x1="0" y1="0" x2="1" y2="1">' +
    `<stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/>` +
    '</linearGradient></defs>' +
    '<circle cx="12" cy="12" r="11" fill="url(#pg)"/>' +
    `<g fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</g>` +
    ring + '</svg>';
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

// 把一段公开链接 / 文本编码为二维码 SVG（离线生成，不外传数据）；失败返回 null
function buildQrUri(text) {
  const content = String(text || '').trim();
  if (!content || content.length > 500) return null;
  try {
    const qr = qrFactory(0, 'M');
    qr.addData(content, 'Byte');
    qr.make();
    const n = qr.getModuleCount();
    const margin = 3;
    const size = n + margin * 2;
    let d = '';
    for (let r = 0; r < n; r += 1) {
      for (let c = 0; c < n; c += 1) {
        if (qr.isDark(r, c)) d += `M${c + margin} ${r + margin}h1v1h-1z`;
      }
    }
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}">` +
      `<rect width="${size}" height="${size}" fill="#FFFFFF"/>` +
      `<path d="${d}" fill="#15181E"/></svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  } catch (e) {
    return null;
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, Math.max(0, ms || 0)));
}

function normalizeText(input) {
  return String(input || '')
    .toLowerCase()
    .replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/[（(\[【][^）)\]】]{0,40}[）)\]】]/g, ' ')
    .replace(/[^\p{L}\p{N}\u4e00-\u9fff]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitArtistTokens(artist) {
  return String(artist || '')
    .split(/\s*(?:\/|、|&|,|，|\||;|\bfeat\.?\b|\bft\.?\b|\bx\b)\s*/i)
    .map((s) => normalizeText(s))
    .filter((s) => s.length >= 1);
}

function isPlaylistCapacityError(err) {
  const msg = String((err && (err.message || err.errmsg)) || err || '');
  return PLAYLIST_CAPACITY_ERROR_RE.test(msg);
}

function buildSplitPlaylistName(baseName, volumeIndex) {
  const clean = String(baseName || '导入歌单').trim() || '导入歌单';
  if (volumeIndex <= 1) return clean.slice(0, 40);
  const suffix = ` (${volumeIndex})`;
  return `${clean.slice(0, Math.max(1, 40 - suffix.length))}${suffix}`;
}

function compactSongForCheckpoint(song) {
  if (!song || !song.hash) return null;
  return {
    id: String(song.id || song.hash),
    hash: String(song.hash),
    hash320: song.hash320 || undefined,
    hashFlac: song.hashFlac || undefined,
    hashHigh: song.hashHigh || undefined,
    mixSongId: song.mixSongId || undefined,
    albumId: song.albumId || undefined,
    title: String(song.title || ''),
    artist: String(song.artist || ''),
    album: String(song.album || ''),
    duration: Number(song.duration || 0),
    coverUrl: String(song.coverUrl || ''),
  };
}

function formatDuration(sec) {
  const s = Math.max(0, Math.round(Number(sec || 0)));
  if (!s) return '';
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

function msToSec(v) {
  const n = Number(v || 0);
  if (!n) return 0;
  return n > 1000 ? Math.round(n / 1000) : Math.round(n);
}

function maskSecret(v) {
  const s = String(v || '');
  if (s.length <= 8) return '••••';
  return `${s.slice(0, 4)}••••${s.slice(-4)}`;
}

function cookieValue(cookie, name) {
  const m = new RegExp(`(?:^|;\\s*)${name}=([^;]+)`, 'i').exec(String(cookie || ''));
  return m ? m[1].trim() : '';
}

// ---------------- 凭证智能解析 ----------------
// 手机用户往往只能整段复制 Cookie（甚至带 `Cookie:` 前缀、带换行、带引号），
// 这里统一清洗后按平台挑出必需字段，用户无需自己找 key。
function normalizeCredentialText(raw) {
  let text = String(raw || '');
  text = text.replace(/^\s*(cookie|set-cookie)\s*:/i, '');
  text = text.replace(/[\r\n\t]+/g, ' ');
  text = text.replace(/^["'`]+|["'`]+$/g, '').trim();
  text = text.replace(/\s{2,}/g, ' ');
  return text;
}

function parseCredentialPairs(raw) {
  const text = normalizeCredentialText(raw);
  const map = {};
  if (!text.includes('=')) return { text, map, pairs: 0 };
  const chunks = text.split(/;+\s*/);
  let pairs = 0;
  for (const chunk of chunks) {
    const m = /^([^=;\s]{1,64})\s*=\s*(.*)$/.exec(chunk.trim());
    if (!m) continue;
    const key = m[1].trim();
    const val = m[2].trim();
    if (!key) continue;
    map[key.toLowerCase()] = val;
    pairs += 1;
  }
  return { text, map, pairs };
}

function pickCredentialField(map, names) {
  for (const n of names) {
    const v = map[String(n).toLowerCase()];
    if (v) return v;
  }
  return '';
}

function detectCredentialPlatform(raw) {
  const { text, map, pairs } = parseCredentialPairs(raw);
  if (!text) return '';
  if (pairs) {
    if (map['music_u']) return 'netease';
    if (map['qm_keyst'] || map['qqmusic_key'] || map['uin'] || map['p_uin'] || map['p_skey']) return 'qq';
    if (map['media-user-token'] || map['media_user_token']) return 'apple';
    if (map['sessionid'] && (map['sid_tt'] || map['sid_guard'] || map['ttwid'] || map['odin_tt'])) return 'qishui';
    if (map['sessionid']) return 'qishui';
    return '';
  }
  if (/^MUSIC_U=/i.test(text) || /^[0-9a-z%]{60,}$/i.test(text)) return 'netease';
  if (/^(Q_H_L_|Q_H_)/.test(text)) return 'qq';
  return '';
}

// 输出目标平台可直接使用的 Cookie 字符串；缺字段时抛出带引导的错误
function buildPlatformCredential(target, raw) {
  const { text, map, pairs } = parseCredentialPairs(raw);
  if (!text) throw new Error('请先粘贴凭证');
  if (target === 'netease') {
    const musicU = pickCredentialField(map, ['music_u']) || (!pairs ? text : '');
    if (!musicU) throw new Error('未识别到 MUSIC_U，请复制网易云整串 Cookie 或只粘贴 MUSIC_U 的值');
    return { cookie: `MUSIC_U=${musicU}; os=pc; appver=8.9.70`, field: 'MUSIC_U', hint: 'MUSIC_U' };
  }
  if (target === 'qq') {
    const uinRaw = pickCredentialField(map, ['uin', 'p_uin']);
    const uinMatch = /^o?0*(\d{5,15})$/.exec(uinRaw);
    const uin = uinMatch ? uinMatch[1] : !pairs && /^\d{5,15}$/.test(text) ? text : '';
    const key = pickCredentialField(map, ['qm_keyst', 'qqmusic_key', 'p_skey']);
    if (!uin) throw new Error('未识别到 uin，请粘贴 y.qq.com 整串 Cookie（需含 uin=… 与 qm_keyst=…）');
    if (!key) throw new Error('未识别到 qm_keyst / qqmusic_key，请重新复制 y.qq.com 整串 Cookie');
    return {
      cookie: `uin=${uin}; qm_keyst=${key}; qqmusic_key=${key}`,
      field: 'uin + qm_keyst',
      hint: `uin=${uin}, qm_keyst=${maskSecret(key)}`,
    };
  }
  if (target === 'qishui') {
    const sid = pickCredentialField(map, ['sessionid']) || (!pairs ? text : '');
    if (!sid) throw new Error('未识别到 sessionid，请复制汽水音乐整串 Cookie 或只粘贴 sessionid 的值');
    return { cookie: `sessionid=${sid}`, field: 'sessionid', hint: 'sessionid' };
  }
  if (target === 'apple') {
    const mut = pickCredentialField(map, ['media-user-token', 'media_user_token']) || (!pairs ? text : '');
    if (!mut) throw new Error('未识别到 media-user-token，请复制 music.apple.com 整串 Cookie');
    return { cookie: mut, field: 'media-user-token', hint: 'media-user-token' };
  }
  throw new Error('当前平台不支持凭证登录');
}

function parsePlainTextTracks(rawText) {
  const lines = String(rawText || '').replace(/\r\n/g, '\n').split('\n');
  const out = [];
  const seen = new Set();
  for (const rawLine of lines) {
    let line = rawLine.trim();
    if (!line || line.startsWith('#') || /^https?:\/\//i.test(line)) continue;
    line = line.replace(/^(?:\[\d+\]|\(?\d{1,4}\)?[.)、\s-]+|[-•·]\s+)/, '').trim();
    if (!line) continue;
    let title = '';
    let artist = '';
    const bookMatch = /^《([^》]+)》\s*(?:[-—/|·]\s*)?(.*)$/.exec(line);
    if (bookMatch) {
      title = bookMatch[1].trim();
      artist = (bookMatch[2] || '').trim();
    } else {
      const sepMatch = /^(.+?)\s+(?:-|—|–|\/|\|)\s+(.+)$/.exec(line);
      if (sepMatch) {
        title = sepMatch[1].trim();
        artist = sepMatch[2].trim();
      } else {
        const tightDash = /^([^-\n]{2,}?)-([^-\n]{1,})$/.exec(line);
        if (tightDash) {
          title = tightDash[1].trim();
          artist = tightDash[2].trim();
        } else {
          title = line;
        }
      }
    }
    title = title.replace(/^["'《「『]+|["'》」』]+$/g, '').trim();
    artist = artist.replace(/^["'《「『]+|["'》」』]+$/g, '').trim();
    if (!title) continue;
    const dedupeKey = `${normalizeText(title)}::${normalizeText(artist)}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    out.push({ title, artist, durationSec: 0 });
    if (out.length >= MAX_IMPORT_TRACKS) break;
  }
  return out;
}

function scoreCandidate(source, candidate, excludeVariants) {
  if (!candidate || !candidate.hash) return -999;
  const srcTitleRaw = String(source.title || '');
  const srcTitle = normalizeText(srcTitleRaw);
  const candTitleRaw = String(candidate.title || '');
  const candTitle = normalizeText(candTitleRaw);
  if (!srcTitle || !candTitle) return 0;
  let score = 0;
  if (candTitle === srcTitle) {
    score += 52;
  } else if (candTitle.includes(srcTitle) || srcTitle.includes(candTitle)) {
    const ratio = Math.min(candTitle.length, srcTitle.length) / Math.max(candTitle.length, srcTitle.length, 1);
    score += Math.round(24 + ratio * 20);
  } else {
    const srcWords = srcTitle.split(' ').filter(Boolean);
    const hits = srcWords.filter((w) => candTitle.includes(w)).length;
    if (srcWords.length > 0 && hits > 0) {
      score += Math.round((hits / srcWords.length) * 26);
    }
  }
  const srcArtists = splitArtistTokens(source.artist);
  const candArtists = splitArtistTokens(candidate.artist);
  if (srcArtists.length > 0 && candArtists.length > 0) {
    let artistMatched = false;
    for (const sa of srcArtists) {
      if (candArtists.some((ca) => ca === sa || ca.includes(sa) || sa.includes(ca))) {
        artistMatched = true;
        break;
      }
    }
    score += artistMatched ? 34 : -10;
  } else if (srcArtists.length === 0) {
    score += 10;
  }
  const srcDur = Number(source.durationSec || 0);
  const candDur = Number(candidate.duration || 0);
  if (srcDur > 20 && candDur > 20) {
    const diff = Math.abs(srcDur - candDur);
    if (diff <= 4) score += 16;
    else if (diff <= 12) score += 8;
    else if (diff > 45) score -= 18;
  }
  if (VERSION_PENALTY_RE.test(candTitleRaw) && !VERSION_PENALTY_RE.test(srcTitleRaw)) {
    // 默认排除 Live / DJ / 伴奏 / Remix / 翻唱等版本；勾选「包含版本」后仅降分不剔除
    if (excludeVariants) return -999;
    score -= 34;
  }
  if (candidate.isGray) score -= 12;
  return score;
}

function pickBestCandidate(source, candidates, excludeVariants) {
  if (!Array.isArray(candidates) || !candidates.length) return null;
  let best = null;
  let bestScore = -999;
  for (const cand of candidates) {
    const s = scoreCandidate(source, cand, excludeVariants);
    if (s > bestScore) {
      bestScore = s;
      best = cand;
    }
  }
  return bestScore >= 38 ? { song: best, score: bestScore } : null;
}

function extractNetEaseTrack(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const title = String(raw.name || '').trim();
  if (!title) return null;
  const artistsArr = Array.isArray(raw.ar) ? raw.ar : Array.isArray(raw.artists) ? raw.artists : [];
  const artist = artistsArr.map((a) => String((a && a.name) || '').trim()).filter(Boolean).join(' / ');
  return { id: String(raw.id || ''), title, artist, durationSec: msToSec(raw.dt || raw.duration) };
}

function extractQqTrack(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const title = String(raw.songname || raw.name || raw.title || '').trim();
  if (!title) return null;
  const singers = Array.isArray(raw.singer) ? raw.singer : [];
  const artist = singers.map((s) => String((s && (s.name || s.title)) || '').trim()).filter(Boolean).join(' / ');
  return { title, artist, durationSec: Math.round(Number(raw.interval || raw.duration || 0) || 0) };
}

function extractLunaTrack(entity) {
  const track =
    (entity && (entity.track ||
      (entity.track_wrapper && entity.track_wrapper.track) ||
      (entity.entity && entity.entity.track) ||
      (entity.entity && entity.entity.track_wrapper && entity.entity.track_wrapper.track))) ||
    entity;
  if (!track || (!track.id && !track.track_id)) return null;
  const title = String(track.name || track.title || '').trim();
  if (!title) return null;
  const artists = Array.isArray(track.artists) ? track.artists : [];
  const artist = artists.map((a) => String((a && a.name) || '').trim()).filter(Boolean).join(' / ');
  return {
    id: String(track.id || track.track_id),
    title,
    artist,
    durationSec: msToSec(track.duration || track.duration_ms),
  };
}

function extractMiguTrack(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const title = String(raw.songName || raw.name || '').trim();
  if (!title) return null;
  const names = [];
  const pushName = (n) => {
    const s = String(n || '').trim();
    if (s && !names.includes(s)) names.push(s);
  };
  for (const s of Array.isArray(raw.singers) ? raw.singers : []) pushName(s && s.name);
  for (const s of Array.isArray(raw.singerList) ? raw.singerList : []) pushName(s && s.name);
  if (!names.length && raw.singer) String(raw.singer).split('|').forEach(pushName);
  return {
    id: String(raw.contentId || raw.songId || raw.id || ''),
    title,
    artist: names.join(' / '),
    durationSec: msToSec(raw.duration || raw.length),
  };
}

function extractKuwoTrack(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const title = String(raw.name || raw.song_name || '').trim();
  if (!title) return null;
  return {
    id: String(raw.id || ''),
    title,
    artist: String(raw.artist || raw.artist_name || '').trim(),
    durationSec: msToSec(raw.duration),
  };
}

function lunaQuery(extra) {
  const base = {
    aid: '386088',
    app_name: 'luna_pc',
    region: 'cn',
    geo_region: 'cn',
    os_region: 'cn',
    device_id: '3753066532709850',
    iid: '3753066532713946',
    version_name: '3.5.2',
    version_code: '30050200',
    channel: 'official',
    build_mode: 'master',
    ac: 'wifi',
    tz_name: 'Asia/Shanghai',
    device_platform: 'windows',
    device_type: 'Windows',
    os_version: 'Windows 10',
    fp: '3753066532709850',
  };
  const merged = { ...base, ...(extra || {}) };
  return Object.keys(merged)
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(String(merged[k]))}`)
    .join('&');
}

function qqProfileAssetParams(uin, reqtype, offset, limit) {
  return [
    'format=json',
    'inCharset=utf8',
    'outCharset=utf-8',
    'platform=yqq.json',
    'needNewCode=0',
    `loginUin=${encodeURIComponent(uin)}`,
    'hostUin=0',
    'notice=0',
    'g_tk=5381',
    'ct=20',
    'cid=205360956',
    `userid=${encodeURIComponent(uin)}`,
    `reqtype=${reqtype}`,
    `sin=${offset}`,
    `ein=${offset + limit - 1}`,
  ].join('&');
}

module.exports = defineMelunePlugin({
  async setup(ctx) {
    let prefs = await ctx.storage.get(STORAGE_PREFS_KEY, {
      dedupeTracks: true,
      createPrivate: false,
      gentleMode: false,
      includeVersions: false,
    });
    prefs = {
      dedupeTracks: prefs && typeof prefs.dedupeTracks === 'boolean' ? prefs.dedupeTracks : true,
      createPrivate: Boolean(prefs && prefs.createPrivate),
      gentleMode: Boolean(prefs && prefs.gentleMode),
      includeVersions: Boolean(prefs && prefs.includeVersions),
    };

    let accounts = await ctx.storage.get(STORAGE_ACCOUNTS_KEY, {});
    if (!accounts || typeof accounts !== 'object') accounts = {};
    let history = await ctx.storage.get(STORAGE_HISTORY_KEY, []);
    if (!Array.isArray(history)) history = [];
    let savedCheckpoint = await ctx.storage.get(STORAGE_CHECKPOINT_KEY, null);
    if (!savedCheckpoint || !Array.isArray(savedCheckpoint.results) || !savedCheckpoint.results.length) {
      savedCheckpoint = null;
    }

    let platform = 'netease';
    let phase = 'source'; // 'source' | 'parsing' | 'matching' | 'ready' | 'importing' | 'done'
    let errorMessage = '';
    let sourceLabel = '';
    let playlistName = '';
    let sourceTracks = [];
    let previewItems = [];
    let matchedChecked = 0;
    let fetchDone = 0;
    let fetchTotal = 0;
    let writeDone = 0;
    let writeTotal = 0;
    let writeTargetLabel = '';
    let stopRequested = false;
    let userPlaylists = [];
    let loadingPlaylists = false;
    let targetPlaylistMode = 'new';
    let selectedPlaylistId = '';
    let createdPlaylistId = '';
    let lastImportedSummary = '';
    let lastImportedSongs = [];
    let truncatedFromTotal = 0;
    let runSeq = 0;

    // 账号歌单浏览状态
    let accountPlaylists = [];
    let accountLoading = false;
    let accountError = '';
    let cookieInput = '';
    let linkInput = '';
    let textInput = '';
    let hostPlaylists = [];
    let hostLoading = false;

    // 链接二维码（手机扫码打开公开链接；不做扫码登录）
    let qrInput = '';
    let qrResult = null;

    // 预览筛选与单曲替换
    let previewFilter = 'all';
    let previewKeyword = '';
    let previewLimit = PREVIEW_PAGE_SIZE;
    let swapTargetIdx = -1;
    let swapQuery = '';
    let swapCandidates = [];
    let swapSearching = false;
    let directHashMode = false;

    async function savePrefs(patch) {
      prefs = { ...prefs, ...patch };
      await ctx.storage.set(STORAGE_PREFS_KEY, prefs);
      ctx.ui.refreshPanel();
    }

    async function saveAccounts() {
      await ctx.storage.set(STORAGE_ACCOUNTS_KEY, accounts);
    }

    async function saveCheckpointSnapshot(checkedCount, items) {
      if (!sourceTracks.length) return;
      const snap = {
        version: 1,
        platform,
        sourceLabel,
        playlistName,
        directHashMode,
        sourceTracks: sourceTracks.map((t) => ({
          title: t.title,
          artist: t.artist || '',
          durationSec: Number(t.durationSec || 0),
        })),
        cursor: Math.min(checkedCount, sourceTracks.length),
        results: items.map((it) => ({
          match: compactSongForCheckpoint(it.match),
          score: Number(it.score || 0),
          included: Boolean(it.included),
        })),
        updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      };
      savedCheckpoint = snap;
      await ctx.storage.set(STORAGE_CHECKPOINT_KEY, snap);
    }

    async function clearCheckpointSnapshot() {
      savedCheckpoint = null;
      await ctx.storage.remove(STORAGE_CHECKPOINT_KEY);
    }

    // ---------------- 网易云 ----------------
    function neteaseHeaders(cookie) {
      const h = {
        'User-Agent': DESKTOP_UA,
        Referer: 'https://music.163.com/',
        Accept: 'application/json, text/plain, */*',
      };
      if (cookie) h.Cookie = cookie;
      return h;
    }

    function normalizeNeteaseCookie(raw) {
      return buildPlatformCredential('netease', raw).cookie;
    }

    async function neteaseLogin(rawCookie) {
      const cookie = normalizeNeteaseCookie(rawCookie);
      if (!cookie) throw new Error('请先粘贴 MUSIC_U Cookie');
      const json = await ctx.http.getJson('https://music.163.com/api/nuser/account/get', neteaseHeaders(cookie), 10000);
      const profile = json && json.profile;
      if (!profile || !profile.userId) throw new Error('登录失败：Cookie 无效或已过期，请重新复制 MUSIC_U');
      accounts.netease = { cookie, uid: String(profile.userId), nickname: String(profile.nickname || '') };
      await saveAccounts();
      return accounts.netease;
    }

    async function neteaseAccountPlaylists() {
      const acc = accounts.netease;
      if (!acc) throw new Error('请先登录网易云账号');
      const out = [];
      for (let offset = 0; offset < MAX_ACCOUNT_PLAYLISTS; offset += 100) {
        const json = await ctx.http.getJson(
          `https://music.163.com/api/user/playlist?uid=${encodeURIComponent(acc.uid)}&limit=100&offset=${offset}`,
          neteaseHeaders(acc.cookie),
          10000,
        );
        const list = (json && Array.isArray(json.playlist) && json.playlist) || [];
        for (const p of list) {
          out.push({
            id: String(p.id),
            name: String(p.name || ''),
            trackCount: Number(p.trackCount || 0),
            coverUrl: String(p.coverImgUrl || ''),
            owned: !p.subscribed,
          });
        }
        if (!json || !json.more || !list.length) break;
      }
      return out;
    }

    async function fetchNetEasePlaylist(id, mySeq) {
      const acc = accounts.netease;
      const headers = neteaseHeaders(acc && acc.cookie);
      let json = await ctx.http.getJson(
        `https://music.163.com/api/v6/playlist/detail?id=${encodeURIComponent(id)}&n=1000&s=0`,
        headers,
        10000,
      );
      let pl = (json && json.playlist) || null;
      if (!pl) {
        json = await ctx.http.getJson(
          `https://music.163.com/api/playlist/detail?id=${encodeURIComponent(id)}`,
          headers,
          10000,
        );
        pl = (json && (json.playlist || json.result)) || null;
      }
      if (!pl) throw new Error('未能读取该网易云歌单（私密歌单请先登录 Cookie）');
      const name = String(pl.name || `网易云歌单 ${id}`).trim();
      const hydratedById = new Map();
      const initialList = Array.isArray(pl.tracks) ? pl.tracks : [];
      for (const raw of initialList) {
        const parsed = extractNetEaseTrack(raw);
        if (parsed && parsed.id) hydratedById.set(parsed.id, parsed);
      }
      const allTrackIds = Array.isArray(pl.trackIds)
        ? pl.trackIds.map((t) => String((t && t.id) || '').trim()).filter(Boolean)
        : [];
      const totalRaw = Math.max(allTrackIds.length, initialList.length);
      truncatedFromTotal = totalRaw > MAX_IMPORT_TRACKS ? totalRaw : 0;
      const trackIds = allTrackIds.slice(0, MAX_IMPORT_TRACKS);
      const missingIds = trackIds.filter((tid) => !hydratedById.has(tid));
      fetchTotal = trackIds.length || initialList.length;
      fetchDone = Math.min(fetchTotal, hydratedById.size);
      sourceLabel = `网易云音乐 · #${id}`;
      if (missingIds.length > 0) ctx.ui.refreshPanel();
      for (let i = 0; i < missingIds.length; i += 100) {
        if (stopRequested || mySeq !== runSeq) break;
        const chunk = missingIds.slice(i, i + 100);
        const cParam = JSON.stringify(chunk.map((tid) => ({ id: Number(tid) })));
        let batch = await ctx.http.getJson(
          `https://music.163.com/api/v3/song/detail?c=${encodeURIComponent(cParam)}`,
          headers,
          10000,
        );
        let songs = (batch && Array.isArray(batch.songs) ? batch.songs : null) || null;
        if (!songs || !songs.length) {
          batch = await ctx.http.getJson(
            `https://music.163.com/api/song/detail?ids=${encodeURIComponent(`[${chunk.join(',')}]`)}`,
            headers,
            10000,
          );
          songs = (batch && Array.isArray(batch.songs) ? batch.songs : null) || [];
        }
        for (const raw of songs) {
          const parsed = extractNetEaseTrack(raw);
          if (parsed && parsed.id) hydratedById.set(parsed.id, parsed);
        }
        fetchDone = Math.min(fetchTotal, hydratedById.size);
        ctx.ui.refreshPanel();
      }
      const tracks = [];
      if (trackIds.length > 0) {
        for (const tid of trackIds) {
          const item = hydratedById.get(tid);
          if (item) tracks.push(item);
        }
      } else {
        for (const raw of initialList.slice(0, MAX_IMPORT_TRACKS)) {
          const parsed = extractNetEaseTrack(raw);
          if (parsed) tracks.push(parsed);
        }
      }
      if (!tracks.length) throw new Error('该歌单暂无可读取曲目，请检查歌单隐私设置');
      return { name, tracks, label: `网易云音乐 · #${id}` };
    }

    // ---------------- QQ 音乐 ----------------
    function qqHeaders(cookie) {
      const h = {
        'User-Agent': DESKTOP_UA,
        Referer: 'https://y.qq.com/',
        Origin: 'https://y.qq.com',
        Accept: 'application/json, text/plain, */*',
      };
      if (cookie) h.Cookie = cookie;
      return h;
    }

    function extractQqUin(cookie) {
      const raw = cookieValue(cookie, 'uin') || cookieValue(cookie, 'p_uin');
      const m = /^o?0*(\d{5,15})$/.exec(raw);
      return m ? m[1] : '';
    }

    async function qqLogin(rawCookie) {
      const cookie = buildPlatformCredential('qq', rawCookie).cookie;
      const uin = extractQqUin(cookie);
      if (!uin) throw new Error('Cookie 中未找到 uin，请确认已复制 y.qq.com 整串 Cookie');
      const json = await ctx.http.getJson(
        `https://c.y.qq.com/rsc/fcgi-bin/fcg_user_created_diss?hostuin=${uin}&sin=0&size=5&format=json&inCharset=utf8&outCharset=utf-8`,
        qqHeaders(cookie),
        10000,
      );
      if (!json || json.code !== 0) throw new Error('登录校验失败：Cookie 无效或已过期');
      accounts.qq = { cookie, uin, nickname: `QQ ${uin}`, hasKeyst: Boolean(cookieValue(cookie, 'qm_keyst')) };
      await saveAccounts();
      return accounts.qq;
    }

    async function qqFavoriteTotal(uin, cookie) {
      const json = await ctx.http.getJson(
        `https://c.y.qq.com/fav/fcgi-bin/fcg_get_profile_order_asset.fcg?${qqProfileAssetParams(uin, '1', 0, 1)}`,
        qqHeaders(cookie),
        10000,
      );
      if (!json || json.code !== 0) return 0;
      return Number((json.data && json.data.totalsong) || 0);
    }

    async function qqAccountPlaylists() {
      const acc = accounts.qq;
      if (!acc) throw new Error('请先登录 QQ 音乐账号');
      const out = [];
      const seen = new Set();
      const add = (p) => {
        if (!p.id || seen.has(p.id)) return;
        seen.add(p.id);
        out.push(p);
      };
      const favTotal = await qqFavoriteTotal(acc.uin, acc.cookie).catch(() => 0);
      if (favTotal > 0) {
        add({ id: 'fav', name: '我喜欢的歌曲', trackCount: favTotal, coverUrl: '', owned: true });
      }
      for (let sin = 0; sin < MAX_ACCOUNT_PLAYLISTS; sin += 100) {
        const json = await ctx.http.getJson(
          `https://c.y.qq.com/rsc/fcgi-bin/fcg_user_created_diss?hostuin=${acc.uin}&sin=${sin}&size=100&format=json&inCharset=utf8&outCharset=utf-8`,
          qqHeaders(acc.cookie),
          10000,
        );
        const data = (json && json.data) || {};
        const list = (Array.isArray(data.disslist) && data.disslist) || (Array.isArray(data.list) && data.list) || [];
        for (const p of list) {
          const id = String(p.dissid || p.tid || '');
          if (!id || id === '0') continue;
          add({
            id,
            name: String(p.diss_name || p.dissname || p.title || ''),
            trackCount: Number(p.song_cnt || p.song_num || p.song_count || p.songnum || 0),
            coverUrl: String(p.diss_cover || p.cover || p.imgurl || ''),
            owned: true,
          });
        }
        if (!list.length || list.length < 100) break;
      }
      for (let sin = 0; sin < MAX_ACCOUNT_PLAYLISTS; sin += 100) {
        const json = await ctx.http.getJson(
          `https://c.y.qq.com/fav/fcgi-bin/fcg_get_profile_order_asset.fcg?${qqProfileAssetParams(acc.uin, '3', sin, 100)}`,
          qqHeaders(acc.cookie),
          10000,
        );
        const list = (json && json.data && Array.isArray(json.data.cdlist) && json.data.cdlist) || [];
        for (const p of list) {
          const id = String(p.dissid || '');
          if (!id || id === '0') continue;
          add({
            id,
            name: String(p.dissname || ''),
            trackCount: Number(p.songnum || 0),
            coverUrl: String(p.logo || ''),
            owned: false,
          });
        }
        if (!list.length || list.length < 100) break;
      }
      return out;
    }

    async function fetchQqFavorites(mySeq) {
      const acc = accounts.qq;
      if (!acc) throw new Error('请先登录 QQ 音乐账号');
      const tracks = [];
      const seen = new Set();
      let total = 0;
      for (let sin = 0; sin < MAX_IMPORT_TRACKS; sin += 100) {
        if (stopRequested || mySeq !== runSeq) break;
        const json = await ctx.http.getJson(
          `https://c.y.qq.com/fav/fcgi-bin/fcg_get_profile_order_asset.fcg?${qqProfileAssetParams(acc.uin, '1', sin, 100)}`,
          qqHeaders(acc.cookie),
          10000,
        );
        if (!json || json.code !== 0) break;
        const data = json.data || {};
        total = Number(data.totalsong || total);
        const list = Array.isArray(data.songlist) ? data.songlist : [];
        for (const wrap of list) {
          const parsed = extractQqTrack(wrap && wrap.data);
          if (!parsed) continue;
          const k = `${normalizeText(parsed.title)}::${normalizeText(parsed.artist)}`;
          if (seen.has(k)) continue;
          seen.add(k);
          tracks.push(parsed);
          if (tracks.length >= MAX_IMPORT_TRACKS) break;
        }
        fetchTotal = Math.min(MAX_IMPORT_TRACKS, Math.max(total, tracks.length));
        fetchDone = tracks.length;
        ctx.ui.refreshPanel();
        if (!list.length || list.length < 100) break;
        if (total > 0 && tracks.length >= Math.min(total, MAX_IMPORT_TRACKS)) break;
      }
      if (total > MAX_IMPORT_TRACKS) truncatedFromTotal = total;
      if (!tracks.length) throw new Error('未读取到我喜欢的歌曲（请确认 Cookie 含 qm_keyst）');
      return { name: '我喜欢的歌曲', tracks, label: 'QQ 音乐 · 我喜欢' };
    }

    async function fetchQqPlaylist(id, mySeq) {
      const acc = accounts.qq;
      const headers = qqHeaders(acc && acc.cookie);
      const rpcTracks = [];
      const seenKeys = new Set();
      let dissName = `QQ 音乐歌单 ${id}`;
      let totalSongNum = 0;
      for (let begin = 0; begin < MAX_IMPORT_TRACKS; begin += 300) {
        if (stopRequested || mySeq !== runSeq) break;
        const rpcRes = await ctx.http.postJson(
          'https://u.y.qq.com/cgi-bin/musicu.fcg',
          {
            comm: { ct: 24, cv: 0 },
            req_0: {
              module: 'srf_diss_info.DissInfoServer',
              method: 'CgiGetDiss',
              param: {
                disstid: Number(id) || 0,
                dirid: 0,
                onlysonglist: begin === 0 ? 0 : 1,
                song_begin: begin,
                song_num: 300,
              },
            },
          },
          headers,
          10000,
        );
        const rpcData = rpcRes && rpcRes.json && rpcRes.json.req_0 && rpcRes.json.req_0.data;
        if (!rpcData) break;
        if (begin === 0) {
          dissName = String((rpcData.dirinfo && rpcData.dirinfo.title) || rpcData.dissname || dissName).trim();
          totalSongNum = Number((rpcData.dirinfo && rpcData.dirinfo.songnum) || rpcData.total_song_num || rpcData.songnum || 0);
          if (totalSongNum > MAX_IMPORT_TRACKS) truncatedFromTotal = totalSongNum;
        }
        const rpcSongs = (rpcData && (rpcData.songlist || rpcData.list)) || [];
        if (!Array.isArray(rpcSongs) || !rpcSongs.length) break;
        let addedOnPage = 0;
        for (const raw of rpcSongs) {
          const parsed = extractQqTrack(raw);
          if (!parsed) continue;
          const k = `${normalizeText(parsed.title)}::${normalizeText(parsed.artist)}::${parsed.durationSec}`;
          if (seenKeys.has(k)) continue;
          seenKeys.add(k);
          rpcTracks.push(parsed);
          addedOnPage += 1;
          if (rpcTracks.length >= MAX_IMPORT_TRACKS) break;
        }
        fetchTotal = Math.min(MAX_IMPORT_TRACKS, Math.max(totalSongNum || 0, rpcTracks.length));
        fetchDone = rpcTracks.length;
        sourceLabel = `QQ 音乐 · #${id}`;
        ctx.ui.refreshPanel();
        if (addedOnPage === 0 || rpcSongs.length < 300) break;
        if (totalSongNum > 0 && rpcTracks.length >= Math.min(totalSongNum, MAX_IMPORT_TRACKS)) break;
      }
      if (rpcTracks.length > 0) return { name: dissName, tracks: rpcTracks, label: `QQ 音乐 · #${id}` };

      const json1 = await ctx.http.getJson(
        `https://c.y.qq.com/qzone/fcg-bin/fcg_ucc_getcdinfo_byids_cp.fcg?type=1&json=1&utf8=1&onlysong=0&new_format=1&disstid=${encodeURIComponent(id)}&format=json&inCharset=utf8&outCharset=utf-8`,
        headers,
        10000,
      );
      const cd1 = json1 && Array.isArray(json1.cdlist) ? json1.cdlist[0] : null;
      if (cd1 && Array.isArray(cd1.songlist) && cd1.songlist.length > 0) {
        const tracks = cd1.songlist.map(extractQqTrack).filter(Boolean).slice(0, MAX_IMPORT_TRACKS);
        return { name: String(cd1.dissname || dissName).trim(), tracks, label: `QQ 音乐 · #${id}` };
      }
      throw new Error('未能读取该 QQ 音乐歌单（私密歌单请先登录含 qm_keyst 的 Cookie）');
    }

    // ---------------- 汽水音乐 ----------------
    function lunaHeaders(cookie) {
      return {
        'User-Agent': LUNA_UA,
        Accept: 'application/json, text/plain, */*',
        Cookie: cookie,
      };
    }

    function normalizeLunaCookie(raw) {
      return buildPlatformCredential('qishui', raw).cookie;
    }

    async function qishuiLogin(rawCookie) {
      const cookie = normalizeLunaCookie(rawCookie);
      if (!cookie) throw new Error('请先粘贴 sessionid Cookie');
      const json = await ctx.http.getJson(
        `https://api.qishui.com/luna/pc/me?${lunaQuery()}`,
        lunaHeaders(cookie),
        10000,
      );
      if (!json || (json.status_code && json.status_code !== 0)) {
        throw new Error(`登录失败：${(json && json.status_info && json.status_info.status_msg) || 'sessionid 无效或已过期'}`);
      }
      const me = (json && json.my_info) || {};
      accounts.qishui = { cookie, uid: String(me.id || ''), nickname: String(me.nickname || me.public_name || '汽水用户') };
      await saveAccounts();
      return accounts.qishui;
    }

    async function qishuiAccountPlaylists() {
      const acc = accounts.qishui;
      if (!acc) throw new Error('请先登录汽水音乐账号');
      const out = [];
      const seen = new Set();
      let cursor = '';
      for (let guard = 0; guard < 20 && out.length < MAX_ACCOUNT_PLAYLISTS; guard += 1) {
        const json = await ctx.http.getJson(
          `https://api.qishui.com/luna/pc/user/playlist?${lunaQuery({ user_id: acc.uid, count: 100, cursor })}`,
          lunaHeaders(acc.cookie),
          10000,
        );
        if (!json || (json.status_code && json.status_code !== 0)) {
          throw new Error((json && json.status_info && json.status_info.status_msg) || '拉取汽水歌单失败');
        }
        const list = (json && (json.playlists || json.playlist_list)) || [];
        for (const p of list) {
          const id = String((p && p.id) || '');
          if (!id || seen.has(id)) continue;
          seen.add(id);
          const resourceCnt = (p && p.resource_cnt) || {};
          out.push({
            id,
            name: String((p && (p.title || p.public_title || p.name)) || '未命名歌单'),
            trackCount: Number((p && (p.count_tracks || p.track_count || resourceCnt.track_cnt)) || 0),
            coverUrl: '',
            owned: true,
          });
        }
        const next = json && (json.next_cursor != null ? String(json.next_cursor) : '');
        if (!json || !json.has_more || !next || next === cursor || !list.length) break;
        cursor = next;
      }
      return out;
    }

    async function fetchQishuiPlaylist(id, mySeq) {
      const acc = accounts.qishui;
      if (!acc) throw new Error('请先登录汽水音乐账号');
      const tracks = [];
      let name = `汽水歌单 ${id}`;
      let total = 0;
      let cursor = '0';
      for (let guard = 0; guard < 50; guard += 1) {
        if (stopRequested || mySeq !== runSeq) break;
        const json = await ctx.http.getJson(
          `https://api.qishui.com/luna/pc/playlist/detail?${lunaQuery({ playlist_id: id, cursor, count: 100 })}`,
          lunaHeaders(acc.cookie),
          10000,
        );
        if (!json || (json.status_code && json.status_code !== 0)) {
          throw new Error((json && json.status_info && json.status_info.status_msg) || '拉取汽水歌单详情失败');
        }
        const pl = json.playlist;
        if (pl) name = String(pl.title || pl.public_title || pl.name || name);
        if (pl && pl.count_tracks) total = Number(pl.count_tracks);
        const resources = Array.isArray(json.media_resources) ? json.media_resources : [];
        if (!resources.length) break;
        for (const item of resources) {
          if (item && item.type && item.type !== 'track') continue;
          const parsed = extractLunaTrack(item);
          if (parsed) tracks.push(parsed);
          if (tracks.length >= MAX_IMPORT_TRACKS) break;
        }
        fetchTotal = Math.min(MAX_IMPORT_TRACKS, Math.max(total, tracks.length));
        fetchDone = tracks.length;
        sourceLabel = `汽水音乐 · ${name}`;
        ctx.ui.refreshPanel();
        if (tracks.length >= MAX_IMPORT_TRACKS) break;
        if (total && tracks.length >= total) break;
        const next = json.next_cursor != null ? String(json.next_cursor) : json.cursor != null ? String(json.cursor) : '';
        if (!next || next === '' || next === cursor) break;
        cursor = next;
      }
      if (total > MAX_IMPORT_TRACKS) truncatedFromTotal = total;
      if (!tracks.length) throw new Error('该汽水歌单暂无可读取曲目');
      return { name, tracks, label: `汽水音乐 · ${name}` };
    }

    // ---------------- Apple Music ----------------
    async function getAppleBearer() {
      const cached = await ctx.storage.get(STORAGE_APPLE_TOKEN_KEY, null);
      if (cached && cached.token && Date.now() - Number(cached.at || 0) < 20 * 24 * 3600 * 1000) {
        return cached.token;
      }
      const home = await ctx.http.getText('https://music.apple.com/', { 'User-Agent': DESKTOP_UA }, 12000);
      const html = String((home && home.body) || '');
      const bundleMatch = /(?:src|href)=["']([^"']*assets\/index[^"']*\.js)["']/i.exec(html);
      if (!bundleMatch) throw new Error('未能从 Apple Music 网页提取访问令牌（页面结构可能已变化）');
      let bundlePath = bundleMatch[1];
      if (/^\/\//.test(bundlePath)) bundlePath = `https:${bundlePath}`;
      else if (!/^https?:/i.test(bundlePath)) bundlePath = `https://music.apple.com/${bundlePath.replace(/^\//, '')}`;
      const js = await ctx.http.getText(bundlePath, { 'User-Agent': DESKTOP_UA }, 15000);
      const body = String((js && js.body) || '');
      const tokens = body.match(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g) || [];
      if (!tokens.length) throw new Error('未在 Apple Music 脚本中找到访问令牌');
      const preferred = tokens.find((t) => t.startsWith('eyJhbGciOiJFUzI1NiIsImtpZCI6IldlYlBsYXlLaWQifQ'));
      const token = preferred || tokens[0];
      await ctx.storage.set(STORAGE_APPLE_TOKEN_KEY, { token, at: Date.now() });
      return token;
    }

    function appleHeaders(bearer, mediaUserToken) {
      return {
        'User-Agent': DESKTOP_UA,
        Authorization: `Bearer ${bearer}`,
        Origin: 'https://music.apple.com',
        Referer: 'https://music.apple.com/',
        Accept: 'application/json',
        Cookie: `media-user-token=${mediaUserToken}`,
      };
    }

    function normalizeAppleCookie(raw) {
      const text = String(raw || '').trim();
      if (!text) return '';
      const v = cookieValue(text, 'media-user-token');
      return v || text;
    }

    async function appleLogin(rawCookie) {
      const mut = buildPlatformCredential('apple', rawCookie).cookie;
      if (!mut) throw new Error('请先粘贴 media-user-token');
      const bearer = await getAppleBearer();
      const json = await ctx.http.getJson(
        'https://amp-api.music.apple.com/v1/me/library/playlists?limit=1',
        appleHeaders(bearer, mut),
        12000,
      );
      if (!json || !Array.isArray(json.data)) {
        throw new Error('登录失败：media-user-token 无效或已过期（需 Apple Music 有效订阅）');
      }
      accounts.apple = { cookie: mut, nickname: 'Apple Music 资料库' };
      await saveAccounts();
      return accounts.apple;
    }

    async function appleAccountPlaylists() {
      const acc = accounts.apple;
      if (!acc) throw new Error('请先登录 Apple Music');
      const bearer = await getAppleBearer();
      const out = [];
      let url = 'https://amp-api.music.apple.com/v1/me/library/playlists?limit=100';
      for (let guard = 0; guard < 10 && url && out.length < MAX_ACCOUNT_PLAYLISTS; guard += 1) {
        const json = await ctx.http.getJson(url, appleHeaders(bearer, acc.cookie), 12000);
        const list = (json && Array.isArray(json.data) && json.data) || [];
        for (const p of list) {
          const attrs = (p && p.attributes) || {};
          out.push({
            id: String(p.id || ''),
            name: String(attrs.name || '未命名歌单'),
            trackCount: Number(attrs.trackCount || 0),
            coverUrl: '',
            owned: true,
          });
        }
        const next = json && json.next;
        url = next ? (String(next).startsWith('http') ? String(next) : `https://amp-api.music.apple.com${next}`) : '';
        if (!list.length) break;
      }
      return out;
    }

    async function fetchApplePlaylist(id, name, mySeq) {
      const acc = accounts.apple;
      if (!acc) throw new Error('请先登录 Apple Music');
      const bearer = await getAppleBearer();
      const tracks = [];
      let url = `https://amp-api.music.apple.com/v1/me/library/playlists/${encodeURIComponent(id)}/tracks?limit=100`;
      for (let guard = 0; guard < 30 && url; guard += 1) {
        if (stopRequested || mySeq !== runSeq) break;
        const json = await ctx.http.getJson(url, appleHeaders(bearer, acc.cookie), 12000);
        const list = (json && Array.isArray(json.data) && json.data) || [];
        for (const t of list) {
          const attrs = (t && t.attributes) || {};
          const title = String(attrs.name || '').trim();
          if (!title) continue;
          tracks.push({
            id: String(t.id || ''),
            title,
            artist: String(attrs.artistName || '').trim(),
            durationSec: msToSec(attrs.durationInMillis),
          });
          if (tracks.length >= MAX_IMPORT_TRACKS) break;
        }
        fetchTotal = Math.max(tracks.length, fetchTotal);
        fetchDone = tracks.length;
        sourceLabel = `Apple Music · ${name}`;
        ctx.ui.refreshPanel();
        if (tracks.length >= MAX_IMPORT_TRACKS) break;
        const next = json && json.next;
        url = next ? (String(next).startsWith('http') ? String(next) : `https://amp-api.music.apple.com${next}`) : '';
        if (!list.length) break;
      }
      if (!tracks.length) throw new Error('该 Apple Music 歌单暂无可读取曲目');
      return { name: name || 'Apple Music 歌单', tracks, label: `Apple Music · ${name}` };
    }

    // ---------------- 酷狗（宿主账号 + 公开链接） ----------------
    async function loadHostPlaylists() {
      if (hostLoading) return;
      hostLoading = true;
      ctx.ui.refreshPanel();
      try {
        const list = await ctx.kugou.listUserPlaylists();
        hostPlaylists = Array.isArray(list) ? list : [];
        accountError = '';
      } catch (err) {
        hostPlaylists = [];
        accountError = (err && err.message) || '读取酷狗账号歌单失败，请确认弥音已登录酷狗账号';
      } finally {
        hostLoading = false;
        ctx.ui.refreshPanel();
      }
    }

    function kugouSongFromRaw(item) {
      const hash = String(item.hash || item.FileHash || '').trim();
      if (!/^[a-f0-9]{32}$/i.test(hash)) return null;
      let title = String(item.name || item.songname || '').trim();
      let artist = '';
      if (Array.isArray(item.singerinfo) && item.singerinfo.length) {
        artist = item.singerinfo.map((s) => String((s && s.name) || '').trim()).filter(Boolean).join(' / ');
      } else if (item.singername) {
        artist = String(item.singername).trim();
      }
      if (!artist && item.filename && String(item.filename).includes(' - ')) {
        const parts = String(item.filename).split(' - ');
        artist = parts[0].trim();
        title = parts.slice(1).join(' - ').trim() || title;
      }
      if (!title) return null;
      const cover = String((item.trans_param && item.trans_param.union_cover) || item.cover || '').replace('{size}', '240');
      return {
        id: hash,
        hash,
        title,
        artist,
        album: String((item.albuminfo && item.albuminfo.name) || item.album_name || ''),
        duration: msToSec(item.timelen || item.duration),
        coverUrl: cover,
      };
    }

    async function fetchKugouCollection(gcid, mySeq) {
      const page = await ctx.http.getText(
        `https://www.kugou.com/songlist/${encodeURIComponent(gcid)}/`,
        { 'User-Agent': MOBILE_UA, Referer: 'https://m.kugou.com/' },
        12000,
      );
      const html = String((page && page.body) || '');
      const m = /window\.\$output\s*=\s*(\{[\s\S]*?\})\s*;\s*<\/script>/.exec(html);
      if (!m) throw new Error('未能解析酷狗歌单页面（歌单可能为私密，请在酷狗中设为公开后重试）');
      let data;
      try {
        data = JSON.parse(m[1]);
      } catch {
        throw new Error('酷狗歌单页面数据解析失败');
      }
      const info = (data && data.info) || {};
      const listInfo = info.listinfo || {};
      const rawSongs = Array.isArray(info.songs) ? info.songs : [];
      const songs = [];
      for (const item of rawSongs) {
        if (stopRequested || mySeq !== runSeq) break;
        const song = kugouSongFromRaw(item);
        if (song) songs.push(song);
        if (songs.length >= MAX_IMPORT_TRACKS) break;
      }
      if (!songs.length) throw new Error('该酷狗歌单暂无可读取曲目');
      const name = String(listInfo.name || '酷狗歌单').trim();
      if (Number(listInfo.count || 0) > MAX_IMPORT_TRACKS) truncatedFromTotal = Number(listInfo.count);
      return { name, songs, label: `酷狗音乐 · ${name}` };
    }

    async function fetchKugouSpecial(specialid, mySeq) {
      const songs = [];
      let total = 0;
      let name = `酷狗歌单 ${specialid}`;
      for (let page = 1; page <= 10; page += 1) {
        if (stopRequested || mySeq !== runSeq) break;
        const json = await ctx.http.getJson(
          `http://mobilecdn.kugou.com/api/v3/special/song?specialid=${encodeURIComponent(specialid)}&page=${page}&pagesize=300&version=9108&area_code=1`,
          { 'User-Agent': IPHONE_UA },
          10000,
        );
        const data = (json && json.data) || {};
        total = Number(data.total || total);
        const list = Array.isArray(data.info) ? data.info : [];
        if (!list.length) break;
        for (const item of list) {
          const song = kugouSongFromRaw(item);
          if (song) songs.push(song);
          if (songs.length >= MAX_IMPORT_TRACKS) break;
        }
        fetchTotal = Math.min(MAX_IMPORT_TRACKS, Math.max(total, songs.length));
        fetchDone = songs.length;
        ctx.ui.refreshPanel();
        if (songs.length >= MAX_IMPORT_TRACKS || list.length < 300) break;
      }
      if (total > MAX_IMPORT_TRACKS) truncatedFromTotal = total;
      if (!songs.length) throw new Error('未能读取该酷狗精选歌单');
      return { name, songs, label: `酷狗音乐 · #${specialid}` };
    }

    // ---------------- 酷我 ----------------
    async function fetchKuwoPlaylist(pid, mySeq) {
      const tracks = [];
      let name = `酷我歌单 ${pid}`;
      let total = 0;
      for (let pn = 0; pn < 20; pn += 1) {
        if (stopRequested || mySeq !== runSeq) break;
        const json = await ctx.http.getJson(
          `http://nplserver.kuwo.cn/pl.svc?op=getlistinfo&pid=${encodeURIComponent(pid)}&pn=${pn}&rn=100&encode=utf8&keyset=pl2012&identity=kuwo&pcmp4=1&vipver=1&newver=1`,
          { 'User-Agent': DESKTOP_UA },
          10000,
        );
        if (!json) throw new Error('未能读取该酷我歌单，请确认歌单 ID 正确且已公开');
        if (pn === 0) {
          name = String(json.title || name).trim();
          total = Number(json.total || json.validtotal || 0);
          if (total > MAX_IMPORT_TRACKS) truncatedFromTotal = total;
        }
        const list = Array.isArray(json.musiclist) ? json.musiclist : [];
        if (!list.length) break;
        for (const raw of list) {
          const parsed = extractKuwoTrack(raw);
          if (parsed) tracks.push(parsed);
          if (tracks.length >= MAX_IMPORT_TRACKS) break;
        }
        fetchTotal = Math.min(MAX_IMPORT_TRACKS, Math.max(total, tracks.length));
        fetchDone = tracks.length;
        sourceLabel = `酷我音乐 · ${name}`;
        ctx.ui.refreshPanel();
        if (tracks.length >= MAX_IMPORT_TRACKS || list.length < 100) break;
        if (total && tracks.length >= total) break;
      }
      if (!tracks.length) throw new Error('该酷我歌单为空或不可访问');
      return { name, tracks, label: `酷我音乐 · ${name}` };
    }

    // ---------------- 波点音乐（底层复用酷我歌单接口） ----------------
    async function fetchBodianPlaylist(pid, mySeq) {
      const fetched = await fetchKuwoPlaylist(pid, mySeq);
      const cleanName = String(fetched.name || `波点歌单 ${pid}`).replace(/^酷我音乐\s*·\s*/, '').trim();
      fetched.name = cleanName;
      fetched.label = `波点音乐 · ${cleanName}`;
      sourceLabel = fetched.label;
      return fetched;
    }

    // ---------------- 咪咕 ----------------
    async function fetchMiguPlaylist(pid, mySeq) {
      const tracks = [];
      const seen = new Set();
      let total = 0;
      for (let pageNo = 1; pageNo <= 40; pageNo += 1) {
        if (stopRequested || mySeq !== runSeq) break;
        const json = await ctx.http.getJson(
          `https://app.c.nf.migu.cn/MIGUM3.0/resource/playlist/song/v2.0?pageNo=${pageNo}&pageSize=50&playlistId=${encodeURIComponent(pid)}`,
          { 'User-Agent': IPHONE_UA, Referer: 'http://music.migu.cn/' },
          10000,
        );
        if (!json || (json.code && json.code !== '000000')) {
          throw new Error(`咪咕接口返回异常：${(json && json.info) || '请确认歌单 ID 正确'}`);
        }
        const data = (json && json.data) || {};
        total = Number(data.totalCount || total);
        const list = Array.isArray(data.songList) ? data.songList : [];
        if (!list.length) break;
        for (const raw of list) {
          const parsed = extractMiguTrack(raw);
          if (!parsed) continue;
          const k = parsed.id || `${normalizeText(parsed.title)}::${normalizeText(parsed.artist)}`;
          if (seen.has(k)) continue;
          seen.add(k);
          tracks.push(parsed);
          if (tracks.length >= MAX_IMPORT_TRACKS) break;
        }
        fetchTotal = Math.min(MAX_IMPORT_TRACKS, Math.max(total, tracks.length));
        fetchDone = tracks.length;
        sourceLabel = `咪咕音乐 · #${pid}`;
        ctx.ui.refreshPanel();
        if (tracks.length >= MAX_IMPORT_TRACKS || list.length < 50) break;
        if (total && tracks.length >= total) break;
      }
      if (total > MAX_IMPORT_TRACKS) truncatedFromTotal = total;
      if (!tracks.length) throw new Error('该咪咕歌单为空或不可访问');
      return { name: `咪咕歌单 ${pid}`, tracks, label: `咪咕音乐 · #${pid}` };
    }

    // ---------------- 链接解析 ----------------
    function parseLinkInput(raw, plat) {
      const text = String(raw || '').trim();
      if (!text) return null;
      if (plat === 'netease') {
        if (/^\d{5,15}$/.test(text)) return { kind: 'netease', id: text };
        const m = /playlist(?:\/|\?[^#]*\bid=)(\d{5,15})/i.exec(text) || /[?&]id=(\d{5,15})/i.exec(text);
        if (m) return { kind: 'netease', id: m[1] };
        if (/163cn\.tv|163cn\.link|music\.163\.com/i.test(text)) return { kind: 'netease-short', url: text };
        return null;
      }
      if (plat === 'qq') {
        if (/^\d{5,15}$/.test(text)) return { kind: 'qq', id: text };
        const m = /\/(?:playlist|playsquare|details)\/(\d{5,15})/i.exec(text) || /[?&](?:id|disstid|tid)=(\d{5,15})/i.exec(text);
        if (m) return { kind: 'qq', id: m[1] };
        if (/y\.qq\.com/i.test(text)) return { kind: 'qq-short', url: text };
        return null;
      }
      if (plat === 'kuwo') {
        if (/^\d{5,15}$/.test(text)) return { kind: 'kuwo', id: text };
        const m = /playlist_detail\/(\d{5,15})/i.exec(text) || /[?&]pid=(\d{5,15})/i.exec(text);
        return m ? { kind: 'kuwo', id: m[1] } : null;
      }
      if (plat === 'bodian') {
        if (/^\d{5,15}$/.test(text)) return { kind: 'bodian', id: text };
        const m = /[?&]playlistId=(\d{5,15})/i.exec(text) || /bodian[^\d]{0,24}(\d{5,15})/i.exec(text);
        return m ? { kind: 'bodian', id: m[1] } : null;
      }
      if (plat === 'migu') {
        if (/^\d{5,15}$/.test(text)) return { kind: 'migu', id: text };
        const m = /playlist[^\d]{0,20}(\d{5,15})/i.exec(text) || /[?&]id=(\d{5,15})/i.exec(text);
        return m ? { kind: 'migu', id: m[1] } : null;
      }
      if (plat === 'kugou') {
        const gcid = /(gcid_[a-zA-Z0-9]+)/.exec(text);
        if (gcid) return { kind: 'kugou-gcid', id: gcid[1] };
        const sp = /special\/single\/(\d{4,12})/i.exec(text) || /^\d{4,12}$/.exec(text);
        if (sp) return { kind: 'kugou-special', id: sp[1] };
        return null;
      }
      return null;
    }

    async function resolveShortlinkId(url, plat) {
      const res = await ctx.http.request({
        method: 'GET',
        url,
        headers: { 'User-Agent': MOBILE_UA, Accept: 'text/html,application/xhtml+xml,*/*' },
        connectTimeoutMs: 5000,
        readTimeoutMs: 8000,
        followRedirects: true,
      });
      const finalUrl = String((res && res.url) || '');
      const locHeader = String((res && res.headers && (res.headers.location || res.headers.Location)) || '');
      const body = String((res && res.body) || '');
      const combined = `${finalUrl}\n${locHeader}\n${body.slice(0, 6000)}`;
      if (plat === 'netease') {
        const m = /playlist(?:\/|\?[^"'\s<>#]*\bid=)(\d{5,15})/i.exec(combined) || /[?&]id=(\d{5,15})/i.exec(finalUrl || locHeader);
        return m ? m[1] : '';
      }
      const m =
        /\/(?:playlist|playsquare|details)\/(\d{5,15})/i.exec(combined) ||
        /[?&](?:id|disstid|tid)=(\d{5,15})/i.exec(combined) ||
        /"disstid"\s*:\s*"?(\d{5,15})"?/i.exec(combined);
      return m ? m[1] : '';
    }

    // ---------------- 匹配引擎 ----------------
    function computePreviewStats() {
      let matchedCount = 0;
      let selectedCount = 0;
      let reviewCount = 0;
      let unmatchedCount = 0;
      for (const it of previewItems) {
        if (it.match && it.match.hash) {
          matchedCount += 1;
          if (it.included) selectedCount += 1;
          if (it.score < 62) reviewCount += 1;
        } else {
          unmatchedCount += 1;
        }
      }
      return { matchedCount, selectedCount, reviewCount, unmatchedCount };
    }

    function getFilteredPreviewItems() {
      const kw = normalizeText(previewKeyword);
      return previewItems.filter((it) => {
        const hasMatch = Boolean(it.match && it.match.hash);
        if (previewFilter === 'selected' && (!hasMatch || !it.included)) return false;
        if (previewFilter === 'review' && (!hasMatch || it.score >= 62)) return false;
        if (previewFilter === 'unmatched' && hasMatch) return false;
        if (kw) {
          const hay = normalizeText(
            `${it.source.title} ${it.source.artist} ${(it.match && it.match.title) || ''} ${(it.match && it.match.artist) || ''}`,
          );
          if (!hay.includes(kw)) return false;
        }
        return true;
      });
    }

    function collectSelectedSongs() {
      const out = [];
      const seenHash = new Set();
      for (const it of previewItems) {
        if (!it.included || !it.match || !it.match.hash) continue;
        const h = String(it.match.hash).toLowerCase();
        if (prefs.dedupeTracks && seenHash.has(h)) continue;
        seenHash.add(h);
        out.push(it.match);
      }
      return out;
    }

    async function loadUserPlaylistsSilent() {
      if (loadingPlaylists) return;
      loadingPlaylists = true;
      try {
        const list = await ctx.kugou.listUserPlaylists();
        userPlaylists = Array.isArray(list) ? list.filter((p) => p.isOwner && !p.isFavorite) : [];
      } catch {
        userPlaylists = [];
      } finally {
        loadingPlaylists = false;
      }
    }

    async function enterDirectPreview(songs, name, label) {
      directHashMode = true;
      playlistName = name;
      sourceLabel = label;
      sourceTracks = songs.map((s) => ({ title: s.title, artist: s.artist, durationSec: Number(s.duration || 0) }));
      const seen = new Set();
      previewItems = songs.map((s, i) => {
        const h = String(s.hash).toLowerCase();
        const isDup = prefs.dedupeTracks && seen.has(h);
        seen.add(h);
        return { index: i, source: sourceTracks[i], match: s, score: 100, included: !isDup };
      });
      matchedChecked = songs.length;
      previewFilter = 'all';
      previewKeyword = '';
      previewLimit = PREVIEW_PAGE_SIZE;
      swapTargetIdx = -1;
      targetPlaylistMode = 'new';
      selectedPlaylistId = '';
      phase = 'ready';
      await saveCheckpointSnapshot(matchedChecked, previewItems);
      await loadUserPlaylistsSilent();
      ctx.ui.haptic('success');
      ctx.ui.refreshPanel();
    }

    async function runMatchLoop(mySeq, startCursor, prefilledResults) {
      phase = 'matching';
      const total = sourceTracks.length;
      previewItems = sourceTracks.map((src, i) => {
        const prev = prefilledResults && prefilledResults[i];
        return {
          index: i,
          source: src,
          match: (prev && prev.match) || null,
          score: Number((prev && prev.score) || 0),
          included: prev ? Boolean(prev.included) : false,
        };
      });
      matchedChecked = startCursor;
      previewFilter = 'all';
      previewKeyword = '';
      previewLimit = PREVIEW_PAGE_SIZE;
      swapTargetIdx = -1;
      ctx.ui.refreshPanel();

      const seenHashes = new Set();
      for (let i = 0; i < startCursor; i += 1) {
        const h = previewItems[i] && previewItems[i].match && previewItems[i].match.hash;
        if (h) seenHashes.add(String(h).toLowerCase());
      }

      let cursor = startCursor;
      let consecutiveErrors = 0;
      let lastCheckpointAt = startCursor;
      let lastUiFlushAt = Date.now();
      let savingCheckpoint = false;

      const matchWithBackoff = async (track) => {
        const primaryQuery = track.artist ? `${track.title} ${track.artist}` : track.title;
        for (let attempt = 0; attempt < 2; attempt += 1) {
          try {
            const first = await ctx.kugou.searchSongs(primaryQuery, 1, 8);
            consecutiveErrors = 0;
            let picked = pickBestCandidate(track, (first && first.songs) || [], !prefs.includeVersions);
            if (!picked && track.artist) {
              const retry = await ctx.kugou.searchSongs(track.title, 1, 8);
              picked = pickBestCandidate(track, (retry && retry.songs) || [], !prefs.includeVersions);
            }
            return picked;
          } catch {
            consecutiveErrors += 1;
            const waitMs = consecutiveErrors >= 3 ? 2000 : prefs.gentleMode ? 1200 : 800;
            if (attempt === 0 && !stopRequested && mySeq === runSeq) {
              await sleep(waitMs);
            }
          }
        }
        return null;
      };

      const worker = async () => {
        while (!stopRequested && mySeq === runSeq) {
          const idx = cursor++;
          if (idx >= total) break;
          if (prefs.gentleMode) await sleep(120);
          const picked = await matchWithBackoff(sourceTracks[idx]);
          if (mySeq !== runSeq) return;
          if (picked && picked.song && picked.song.hash) {
            const h = String(picked.song.hash).toLowerCase();
            const isDup = prefs.dedupeTracks && seenHashes.has(h);
            seenHashes.add(h);
            previewItems[idx] = {
              index: idx,
              source: sourceTracks[idx],
              match: picked.song,
              score: picked.score,
              included: !isDup,
            };
          }
          matchedChecked += 1;
          if (!savingCheckpoint && (matchedChecked - lastCheckpointAt >= CHECKPOINT_INTERVAL || matchedChecked === total)) {
            savingCheckpoint = true;
            lastCheckpointAt = matchedChecked;
            try {
              await saveCheckpointSnapshot(matchedChecked, previewItems);
            } finally {
              savingCheckpoint = false;
            }
          }
          const now = Date.now();
          if (now - lastUiFlushAt >= 280 || matchedChecked === total) {
            lastUiFlushAt = now;
            ctx.ui.refreshPanel();
          }
        }
      };

      const concurrency = prefs.gentleMode ? 2 : 4;
      const workerCount = Math.min(concurrency, Math.max(1, total - startCursor));
      await Promise.all(Array.from({ length: workerCount }, () => worker()));
      if (mySeq !== runSeq) return;
      await saveCheckpointSnapshot(matchedChecked, previewItems);
      phase = 'ready';
      await loadUserPlaylistsSilent();
      ctx.ui.haptic('success');
      ctx.ui.refreshPanel();
    }

    async function beginImportFromTracks(fetched, mySeq) {
      if (mySeq !== runSeq) return;
      directHashMode = false;
      sourceTracks = fetched.tracks;
      playlistName = fetched.name || '导入歌单';
      sourceLabel = fetched.label || '外部歌单';
      targetPlaylistMode = 'new';
      selectedPlaylistId = '';
      await runMatchLoop(mySeq, 0, null);
    }

    async function runFetchAndImport(fetchFn, mySeq) {
      phase = 'parsing';
      fetchDone = 0;
      fetchTotal = 0;
      sourceTracks = [];
      previewItems = [];
      matchedChecked = 0;
      errorMessage = '';
      truncatedFromTotal = 0;
      stopRequested = false;
      ctx.ui.refreshPanel();
      try {
        const fetched = await fetchFn();
        await beginImportFromTracks(fetched, mySeq);
      } catch (err) {
        if (mySeq !== runSeq) return;
        phase = 'source';
        errorMessage = (err && err.message) || '歌单读取失败';
        ctx.ui.toast(errorMessage, 3200);
        ctx.ui.refreshPanel();
      }
    }

    // ---------------- 云端写入 ----------------
    async function writeTracksInBatches(initialListId, baseName, tracksToAdd, allowAutoSplit) {
      let activeListId = initialListId;
      let volumeIndex = 1;
      const volumeNames = [baseName];
      let totalAdded = 0;
      let failedBatches = 0;
      writeDone = 0;
      writeTotal = tracksToAdd.length;
      writeTargetLabel = baseName;
      ctx.ui.refreshPanel();
      for (let offset = 0; offset < tracksToAdd.length; offset += WRITE_BATCH_SIZE) {
        const batch = tracksToAdd.slice(offset, offset + WRITE_BATCH_SIZE);
        let batchOk = false;
        for (let attempt = 0; attempt < 3; attempt += 1) {
          try {
            const added = await ctx.kugou.addTracksToPlaylist(activeListId, batch);
            totalAdded += Number(added || batch.length);
            batchOk = true;
            break;
          } catch (err) {
            if (allowAutoSplit && isPlaylistCapacityError(err) && volumeIndex < 8) {
              volumeIndex += 1;
              const nextVolName = buildSplitPlaylistName(baseName, volumeIndex);
              const nextCreated = await ctx.kugou.createPlaylist(nextVolName, prefs.createPrivate);
              const nextId = nextCreated && (nextCreated.listId || nextCreated.id);
              if (!nextId) throw err;
              activeListId = nextId;
              writeTargetLabel = nextVolName;
              volumeNames.push(nextVolName);
              attempt = -1;
              continue;
            }
            if (attempt < 2) await sleep(attempt === 0 ? 600 : 1400);
          }
        }
        if (!batchOk) failedBatches += 1;
        writeDone = Math.min(tracksToAdd.length, offset + batch.length);
        ctx.ui.refreshPanel();
      }
      return { totalAdded, failedBatches, volumeNames, finalListId: activeListId };
    }

    async function executeImportConfirm() {
      const selectedSongs = collectSelectedSongs();
      if (!selectedSongs.length) {
        ctx.ui.toast('请先勾选至少 1 首已匹配曲目');
        return;
      }
      phase = 'importing';
      createdPlaylistId = '';
      lastImportedSongs = selectedSongs;
      ctx.ui.refreshPanel();
      try {
        let targetId = '';
        let targetName = '';
        const allowSplit = targetPlaylistMode === 'new';
        if (targetPlaylistMode === 'existing' && selectedPlaylistId) {
          const found = userPlaylists.find((p) => (p.listId || p.id) === selectedPlaylistId);
          targetId = selectedPlaylistId;
          targetName = (found && found.name) || '现有歌单';
        } else {
          targetName = String(playlistName || '').trim() || `导入歌单 ${new Date().toISOString().slice(0, 10)}`;
          const created = await ctx.kugou.createPlaylist(targetName, prefs.createPrivate);
          targetId = (created && (created.listId || created.id)) || '';
          if (!targetId) throw new Error('创建云端歌单失败，请确认弥音已登录酷狗账号');
        }
        const res = await writeTracksInBatches(targetId, targetName, selectedSongs, allowSplit);
        await ctx.kugou.refreshPlaylists().catch(() => {});
        createdPlaylistId = targetId;
        phase = 'done';
        const volText =
          res.volumeNames.length > 1
            ? `（超容量已分卷：${res.volumeNames.map((n) => `「${n}」`).join('、')}）`
            : `至「${targetName}」`;
        lastImportedSummary = `成功导入 ${res.totalAdded} 首${volText}${res.failedBatches ? ` · ${res.failedBatches} 批跳过` : ''}`;
        await clearCheckpointSnapshot();
        history = [
          {
            name: targetName,
            source: sourceLabel,
            matched: res.totalAdded,
            total: sourceTracks.length,
            at: new Date().toISOString().slice(0, 16).replace('T', ' '),
          },
          ...history,
        ].slice(0, 5);
        await ctx.storage.set(STORAGE_HISTORY_KEY, history);
        ctx.ui.haptic('success');
        ctx.ui.toast(`导入成功：${res.totalAdded} 首已迁入弥音`);
      } catch (err) {
        phase = 'ready';
        ctx.ui.toast((err && err.message) || '写入云端歌单失败，请检查账号登录状态', 3200);
      } finally {
        ctx.ui.refreshPanel();
      }
    }

    async function searchSwapCandidates(query) {
      const q = String(query || '').trim();
      swapQuery = q;
      if (!q) {
        swapCandidates = [];
        ctx.ui.refreshPanel();
        return;
      }
      swapSearching = true;
      ctx.ui.refreshPanel();
      try {
        const res = await ctx.kugou.searchSongs(q, 1, 6);
        swapCandidates = Array.isArray(res && res.songs) ? res.songs.slice(0, 6) : [];
      } catch {
        swapCandidates = [];
        ctx.ui.toast('搜索替换候选失败');
      } finally {
        swapSearching = false;
        ctx.ui.refreshPanel();
      }
    }

    // ---------------- 账号操作 ----------------
    async function doLogin(value) {
      accountError = '';
      const rawCredential = String(value || '').trim();
      if (!rawCredential) {
        accountError = '请先粘贴凭证（整串 Cookie 也可以）';
        ctx.ui.toast(accountError);
        ctx.ui.refreshPanel();
        return;
      }
      // 粘贴的凭证与当前平台不一致时，自动识别并切过去，省掉手机端来回切换
      const detected = detectCredentialPlatform(rawCredential);
      if (detected && detected !== platform && PLATFORM_META[detected] && PLATFORM_META[detected].mode === 'account') {
        platform = detected;
        accountPlaylists = [];
        accountError = '';
        linkInput = '';
        ctx.ui.toast(`已识别为${PLATFORM_META[detected].full}凭证，自动切换平台登录`);
      }
      accountLoading = true;
      ctx.ui.refreshPanel();
      try {
        let acc = null;
        if (platform === 'netease') acc = await neteaseLogin(value);
        else if (platform === 'qq') acc = await qqLogin(value);
        else if (platform === 'qishui') acc = await qishuiLogin(value);
        else if (platform === 'apple') acc = await appleLogin(value);
        else throw new Error('当前平台不支持 Cookie 登录');
        cookieInput = '';
        ctx.ui.haptic('success');
        ctx.ui.toast(`已登录：${acc.nickname || PLATFORM_META[platform].full}（凭证已存放在本机沙箱）`);
        await refreshAccountPlaylists();
      } catch (err) {
        accountError = (err && err.message) || '登录失败';
        ctx.ui.toast(accountError, 3200);
      } finally {
        accountLoading = false;
        ctx.ui.refreshPanel();
      }
    }

    async function refreshAccountPlaylists() {
      accountError = '';
      accountLoading = true;
      accountPlaylists = [];
      ctx.ui.refreshPanel();
      try {
        if (platform === 'netease') accountPlaylists = await neteaseAccountPlaylists();
        else if (platform === 'qq') accountPlaylists = await qqAccountPlaylists();
        else if (platform === 'qishui') accountPlaylists = await qishuiAccountPlaylists();
        else if (platform === 'apple') accountPlaylists = await appleAccountPlaylists();
        if (!accountPlaylists.length) accountError = '该账号下暂无歌单';
      } catch (err) {
        accountError = (err && err.message) || '拉取账号歌单失败';
      } finally {
        accountLoading = false;
        ctx.ui.refreshPanel();
      }
    }

    async function importAccountPlaylist(idx) {
      const p = accountPlaylists[idx];
      if (!p) return;
      const mySeq = ++runSeq;
      if (platform === 'netease') {
        await runFetchAndImport(() => fetchNetEasePlaylist(p.id, mySeq), mySeq);
      } else if (platform === 'qq') {
        if (p.id === 'fav') await runFetchAndImport(() => fetchQqFavorites(mySeq), mySeq);
        else await runFetchAndImport(() => fetchQqPlaylist(p.id, mySeq), mySeq);
      } else if (platform === 'qishui') {
        await runFetchAndImport(() => fetchQishuiPlaylist(p.id, mySeq), mySeq);
      } else if (platform === 'apple') {
        await runFetchAndImport(() => fetchApplePlaylist(p.id, p.name, mySeq), mySeq);
      }
    }

    async function importKugouHostPlaylist(idx) {
      const p = hostPlaylists[idx];
      if (!p) return;
      const gcid = String(p.globalCollectionId || '');
      if (!gcid) {
        ctx.ui.toast('该歌单缺少公开集合 ID，无法读取曲目（可尝试在酷狗中设为公开）', 3200);
        return;
      }
      const mySeq = ++runSeq;
      phase = 'parsing';
      fetchDone = 0;
      fetchTotal = Number(p.trackCount || 0);
      errorMessage = '';
      stopRequested = false;
      sourceLabel = `酷狗音乐 · ${p.name}`;
      ctx.ui.refreshPanel();
      try {
        const fetched = await fetchKugouCollection(gcid, mySeq);
        if (mySeq !== runSeq) return;
        await enterDirectPreview(fetched.songs, p.name || fetched.name, fetched.label);
      } catch (err) {
        if (mySeq !== runSeq) return;
        phase = 'source';
        errorMessage = (err && err.message) || '读取酷狗歌单失败';
        ctx.ui.toast(errorMessage, 3200);
        ctx.ui.refreshPanel();
      }
    }

    async function runLinkImport(value) {
      const raw = String(value || '').trim();
      linkInput = raw;
      if (!raw) {
        ctx.ui.toast('请先粘贴歌单链接或 ID');
        return;
      }
      const parsed = parseLinkInput(raw, platform);
      if (!parsed) {
        accountError = '未识别到有效歌单链接 / ID，请检查输入';
        ctx.ui.toast(accountError, 3000);
        ctx.ui.refreshPanel();
        return;
      }
      const mySeq = ++runSeq;
      if (parsed.kind === 'kugou-gcid' || parsed.kind === 'kugou-special') {
        phase = 'parsing';
        fetchDone = 0;
        fetchTotal = 0;
        errorMessage = '';
        stopRequested = false;
        ctx.ui.refreshPanel();
        try {
          const fetched =
            parsed.kind === 'kugou-gcid'
              ? await fetchKugouCollection(parsed.id, mySeq)
              : await fetchKugouSpecial(parsed.id, mySeq);
          if (mySeq !== runSeq) return;
          await enterDirectPreview(fetched.songs, fetched.name, fetched.label);
        } catch (err) {
          if (mySeq !== runSeq) return;
          phase = 'source';
          errorMessage = (err && err.message) || '读取酷狗歌单失败';
          ctx.ui.toast(errorMessage, 3200);
          ctx.ui.refreshPanel();
        }
        return;
      }
      await runFetchAndImport(async () => {
        if (parsed.kind === 'netease') return fetchNetEasePlaylist(parsed.id, mySeq);
        if (parsed.kind === 'netease-short') {
          const rid = await resolveShortlinkId(parsed.url, 'netease');
          if (!rid) throw new Error('网易云短链解析失败，请直接复制网页链接');
          return fetchNetEasePlaylist(rid, mySeq);
        }
        if (parsed.kind === 'qq') return fetchQqPlaylist(parsed.id, mySeq);
        if (parsed.kind === 'qq-short') {
          const rid = await resolveShortlinkId(parsed.url, 'qq');
          if (!rid) throw new Error('QQ 短链解析失败，请直接复制完整歌单链接');
          return fetchQqPlaylist(rid, mySeq);
        }
        if (parsed.kind === 'kuwo') return fetchKuwoPlaylist(parsed.id, mySeq);
        if (parsed.kind === 'bodian') return fetchBodianPlaylist(parsed.id, mySeq);
        if (parsed.kind === 'migu') return fetchMiguPlaylist(parsed.id, mySeq);
        throw new Error('不支持的链接类型');
      }, mySeq);
    }

    async function runTextImport(value) {
      const raw = String(value || '').trim();
      textInput = raw;
      const tracks = parsePlainTextTracks(raw);
      if (!tracks.length) {
        ctx.ui.toast('未识别到有效曲目，请每行输入「歌名 - 歌手」');
        return;
      }
      const mySeq = ++runSeq;
      await runFetchAndImport(async () => {
        const today = new Date().toISOString().slice(0, 10);
        return {
          name: `番茄音乐导入 ${today}`,
          tracks,
          label: `番茄音乐 · 文本清单 ${tracks.length} 首`,
        };
      }, mySeq);
    }

    // ---------------- 面板 ----------------
    ctx.registerPanel({
      getBadge() {
        if (phase === 'matching') return { text: `匹配 ${matchedChecked}/${sourceTracks.length}`, tone: 'accent' };
        if (phase === 'importing') return { text: `写入 ${writeDone}/${writeTotal}`, tone: 'accent' };
        if (savedCheckpoint) return { text: '可断点续传', tone: 'warning' };
        return { text: '9 源导入', tone: 'muted' };
      },

      render() {
        const stepIdx =
          phase === 'matching' || phase === 'ready' ? 1 : phase === 'importing' || phase === 'done' ? 2 : 0;
        const sections = [
          {
            blocks: [
              {
                type: 'stepper',
                activeIndex: stepIdx,
                steps: [
                  { label: '选择来源', status: stepIdx > 0 ? 'done' : 'active' },
                  { label: '核对曲目', status: stepIdx === 1 ? 'active' : stepIdx > 1 ? 'done' : 'idle' },
                  { label: '导入歌单', status: phase === 'done' ? 'done' : stepIdx === 2 ? 'active' : 'idle' },
                ],
              },
            ],
          },
        ];

        if (phase === 'source' || phase === 'parsing') {
          const meta = PLATFORM_META[platform];
          sections.push({
            blocks: [
              {
                type: 'media-grid',
                columns: 3,
                circle: true,
                title: '选择音乐来源',
                items: PLATFORM_ORDER.map((pid) => {
                  const m = PLATFORM_META[pid];
                  const isActive = platform === pid;
                  return {
                    id: `plat-${pid}`,
                    title: m.label,
                    subtitle: m.mode === 'account' ? '账号直登' : m.mode === 'host' ? '无损直拷' : m.mode === 'link' ? '链接导入' : '文本导入',
                    badge: isActive ? '当前' : undefined,
                    coverUrl: platformIconUri(pid, m, isActive),
                    placeholderColor: m.gradient,
                    action: 'switchPlatform',
                    payload: { id: pid },
                  };
                }),
              },
              {
                type: 'hero-banner',
                title: `${meta.full}歌单迁入`,
                subtitle:
                  meta.mode === 'account'
                    ? '登录账号后自动列出全部歌单，点选即可整单迁入'
                    : meta.mode === 'host'
                      ? '直接读取弥音内已登录的酷狗账号歌单，原样无损复制'
                      : meta.mode === 'link'
                        ? '该平台暂无公开账号接口，粘贴歌单链接 / ID 即可全量迁入'
                        : '该平台暂无公开接口，复制歌单文字逐行导入',
                badge: meta.mode === 'account' ? '账号直登' : meta.mode === 'host' ? '无损直拷' : meta.mode === 'link' ? '链接导入' : '文本导入',
                tone: meta.tone,
              },
            ],
          });

          if (errorMessage) {
            sections.push({ blocks: [{ type: 'notice', tone: 'error', text: errorMessage }] });
          }
          if (accountError && !errorMessage) {
            sections.push({ blocks: [{ type: 'notice', tone: 'warning', text: accountError }] });
          }
          if (phase === 'parsing') {
            sections.push({
              blocks: [
                {
                  type: 'progress',
                  label: `正在获取「${sourceLabel || meta.full}」全部曲目`,
                  current: fetchDone,
                  total: Math.max(1, fetchTotal || 1),
                },
                {
                  type: 'button-row',
                  buttons: [{ id: 'stopParse', label: '停止读取', action: 'stopTask', variant: 'secondary', allowWhileBusy: true }],
                },
              ],
            });
          }

          if (phase === 'source') {
            sections.push({
              blocks: [
                {
                  type: 'notice',
                  tone: 'info',
                  text: '支持的输入：账号登录后点选本人歌单（含私人歌单、我喜欢、自建与收藏）；也支持单曲链接、公开歌单链接 / ID、纯文本歌名（一行一首）、CSV 或「歌名 - 歌手」清单。解析后先在核对列表预览，勾选 / 删除后再导入。付费 / 会员专属曲目仅限本人已订阅、本就可正常试听的迁入，不抓取、不破解付费曲库；遇到登录失效、验证码或页面打不开，可改用公开链接或复制歌名逐行导入。',
                },
              ],
            });
            // 账号登录区
            if (meta.mode === 'account') {
              const acc = accounts[platform];
              if (acc) {
                sections.push({
                  title: '我的账号',
                  blocks: [
                    {
                      type: 'kv-grid',
                      columns: 2,
                      items: [
                        { label: '已登录', value: acc.nickname || meta.full, accent: true },
                        { label: '歌单数', value: String(accountPlaylists.length || '—') },
                      ],
                    },
                    {
                      type: 'button-row',
                      buttons: [
                        {
                          id: 'refreshAcc',
                          label: accountLoading ? '拉取中…' : '刷新账号歌单',
                          action: 'refreshAccountPlaylists',
                          variant: 'primary',
                          loading: accountLoading,
                        },
                        { id: 'logoutAcc', label: '退出登录', action: 'logoutPlatform', variant: 'secondary' },
                      ],
                    },
                    ...(accountPlaylists.length
                      ? [
                          {
                            type: 'track-list',
                            title: '点选歌单整单迁入',
                            emptyText: '暂无歌单',
                            items: accountPlaylists.slice(0, 60).map((p, i) => ({
                              id: `acc-pl-${p.id}`,
                              title: p.name,
                              artist: p.owned ? '我创建的' : '我收藏的',
                              coverUrl: p.coverUrl || '',
                              badge: `${p.trackCount || '?'} 首`,
                              badgeTone: 'accent',
                              action: 'importAccountPlaylist',
                              payload: { index: i },
                            })),
                          },
                        ]
                      : []),
                  ],
                });
              } else {
                sections.push({
                  title: '登录账号（整串 Cookie 直接粘贴即可）',
                  blocks: [
                    ...(meta.phoneFriendly
                      ? []
                      : [
                          {
                            type: 'notice',
                            tone: 'warning',
                            text: `${meta.full} 网页版在手机浏览器较难直接登录取凭证，建议在电脑浏览器登录后复制整串 Cookie 回贴；手机端可优先选用其他支持链接 / 文本导入的来源。`,
                          },
                        ]),
                    {
                      type: 'notice',
                      tone: 'info',
                      text: `手机三步：① 点「复制登录网址」，在手机浏览器粘贴打开 ② 用手机号 / 微信 / QQ 登录并进入「我的音乐」让歌单加载出来 ③ 复制整串 Cookie 粘贴到下方输入框 —— 插件会自动挑出 ${meta.cookieFields.join(' / ') || '所需字段'}，不用你自己找 key。`,
                    },
                    {
                      type: 'button-row',
                      buttons: [
                        {
                          id: 'copyLoginUrl',
                          label: `复制 ${meta.full} 登录网址`,
                          action: 'copyLoginUrl',
                          variant: 'secondary',
                          allowWhileBusy: true,
                        },
                      ],
                    },
                    {
                      type: 'text-input',
                      id: 'cookieInput',
                      label: `${meta.full} 凭证`,
                      placeholder: '整串 Cookie、Cookie: xxx 前缀、或只填关键字段的值，都可以',
                      value: cookieInput,
                      multiline: true,
                      rows: 4,
                      clearable: true,
                      submitLabel: accountLoading ? '登录中…' : '登录并拉取歌单',
                      action: 'loginAccount',
                      hint: meta.phoneHint || meta.cookieHint,
                    },
                  ],
                });
              }
            }

            // 酷狗宿主账号区
            if (meta.mode === 'host') {
              sections.push({
                title: '弥音内的酷狗账号歌单',
                blocks: [
                  {
                    type: 'notice',
                    tone: 'info',
                    text: '酷狗歌单本就同步在弥音中；此处可把任意歌单原样复制 / 合并为新歌单（哈希级无损，无需重新匹配）。',
                  },
                  {
                    type: 'button-row',
                    buttons: [
                      {
                        id: 'refreshHost',
                        label: hostLoading ? '读取中…' : '刷新酷狗歌单',
                        action: 'refreshHostPlaylists',
                        variant: 'primary',
                        loading: hostLoading,
                      },
                    ],
                  },
                  ...(hostPlaylists.length
                    ? [
                        {
                          type: 'track-list',
                          emptyText: '暂无歌单',
                          items: hostPlaylists.slice(0, 60).map((p, i) => ({
                            id: `host-pl-${p.id}`,
                            title: p.name,
                            artist: p.isFavorite ? '我喜欢' : p.isOwner ? '我创建的' : '我收藏的',
                            badge: `${p.trackCount || '?'} 首`,
                            badgeTone: 'accent',
                            action: 'importKugouHostPlaylist',
                            payload: { index: i },
                            secondaryAction: { label: '打开', action: 'openHostPlaylist', payload: { index: i } },
                          })),
                        },
                      ]
                    : []),
                ],
              });
            }

            // 链接导入区
            if (meta.linkPlaceholder) {
              sections.push({
                title: meta.mode === 'link' ? '歌单链接导入' : '链接 / ID 导入',
                blocks: [
                  {
                    type: 'text-input',
                    id: 'linkInput',
                    label: '歌单链接或 ID',
                    placeholder: meta.linkPlaceholder,
                    value: linkInput,
                    multiline: true,
                    rows: 2,
                    clearable: true,
                    submitLabel: '解析并匹配曲库',
                    action: 'startLinkImport',
                  },
                ],
              });
            }

            // 链接二维码：把公开链接生成二维码，手机扫码打开（不做扫码登录）
            sections.push({
              title: '链接二维码（手机扫码打开）',
              blocks: [
                {
                  type: 'notice',
                  tone: 'info',
                  text: '把公开歌单 / 分享链接生成二维码，用手机相机扫码即可在浏览器打开。私密歌单、我喜欢仍需在上方登录后读取；本插件不做扫码登录，也不抓取账号。',
                },
                {
                  type: 'text-input',
                  id: 'qrInput',
                  label: '要生成二维码的链接 / 文本',
                  placeholder: '粘贴歌单分享链接，留空则沿用上方链接',
                  value: qrInput,
                  multiline: true,
                  rows: 2,
                  clearable: true,
                  submitLabel: '生成二维码',
                  action: 'generateQr',
                },
                ...(qrResult
                  ? [
                      {
                        type: 'media-grid',
                        items: [
                          {
                            id: 'qr-preview',
                            title: '用手机相机 / 相册扫码打开',
                            subtitle: qrResult.url,
                            badge: '二维码',
                            coverUrl: qrResult.uri,
                            action: 'generateQr',
                            payload: {},
                          },
                        ],
                      },
                    ]
                  : []),
              ],
            });

            // 文本导入区（番茄）
            if (meta.mode === 'text') {
              sections.push({
                title: '文本歌单导入',
                blocks: [
                  {
                    type: 'notice',
                    tone: 'info',
                    text: '番茄音乐暂无公开歌单接口。在番茄音乐中复制歌单分享文本，或手动整理「歌名 - 歌手」逐行粘贴，即可智能匹配迁入。',
                  },
                  {
                    type: 'text-input',
                    id: 'textInput',
                    label: '曲目列表（每行一首）',
                    placeholder: '晴天 - 周杰伦\n七里香 - 周杰伦\n真的爱你 - Beyond',
                    value: textInput,
                    multiline: true,
                    rows: 6,
                    clearable: true,
                    submitLabel: '解析并匹配曲库',
                    action: 'startTextImport',
                  },
                ],
              });
            }
          }

          if (savedCheckpoint && phase === 'source') {
            sections.push({
              title: '未完成的导入任务',
              blocks: [
                {
                  type: 'hero-banner',
                  title: savedCheckpoint.playlistName || '恢复断点歌单',
                  subtitle: `进度 ${savedCheckpoint.cursor} / ${savedCheckpoint.sourceTracks.length} 首（更新于 ${savedCheckpoint.updatedAt}）`,
                  badge: '断点快照',
                  tone: 'accent',
                  primaryAction: { label: '继续断点匹配', action: 'resumeCheckpoint' },
                  secondaryAction: { label: '直接进预览', action: 'openCheckpointPreview' },
                },
              ],
            });
          }

          sections.push({
            blocks: [
              {
                type: 'collapsible',
                id: 'importPrefs',
                title: '导入偏好与防限流设置',
                summary: prefs.createPrivate ? '私密歌单 · 自动去重' : '公开歌单 · 自动去重',
                blocks: [
                  { type: 'toggle', id: 'dedupeTracks', label: '自动过滤歌单内重复曲目', value: prefs.dedupeTracks, action: 'toggleDedupe' },
                  { type: 'toggle', id: 'createPrivate', label: '默认创建为隐私歌单', value: prefs.createPrivate, action: 'togglePrivate' },
                  {
                    type: 'toggle',
                    id: 'gentleMode',
                    label: '超大歌单 429 稳健慢速并发',
                    sub: '网络频繁触发限流时开启（每首间隔平滑退避）',
                    value: prefs.gentleMode,
                    action: 'toggleGentleMode',
                  },
                  {
                    type: 'toggle',
                    id: 'includeVersions',
                    label: '包含 Live / DJ / 伴奏 / Remix / 翻唱等版本',
                    sub: '默认只匹配正式录音室版本；勾选后才纳入现场、混音、伴奏等版本',
                    value: prefs.includeVersions,
                    action: 'toggleIncludeVersions',
                  },
                ],
              },
              {
                type: 'collapsible',
                id: 'phoneGuide',
                title: '📱 只有手机、没有电脑怎么登录',
                summary: '整串 Cookie 粘贴即可 · 自动识别平台',
                blocks: [
                  {
                    type: 'notice',
                    tone: 'info',
                    text: '本插件已做手机适配：不需要会开发者工具，也不需要电脑。复制整串 Cookie 直接粘贴，插件会自动识别平台（QQ音乐 / 网易云 / 汽水 / Apple）、自动拆出 uin、qm_keyst、MUSIC_U、sessionid 等字段。',
                  },
                  {
                    type: 'notice',
                    tone: 'warning',
                    text: '取 Cookie 的办法（手机）：① 用支持「查看 Cookie」的浏览器（如 Kiwi Browser）打开对应网页登录；② 或在小程序/网页版里登录后，用浏览器自带的「网页转文本 / 分享」拿到 Cookie 字符串；③ 拿到后整段粘贴，别只截一半。',
                  },
                ],
              },
              {
                type: 'collapsible',
                id: 'privacyNote',
                title: '数据与隐私说明',
                summary: '凭证仅存本机沙箱',
                blocks: [
                  {
                    type: 'notice',
                    tone: 'info',
                    text: '所有请求由本机直连各平台官方域名（music.163.com / y.qq.com / api.qishui.com / music.apple.com / kugou.com / kuwo.cn / h5app.kuwo.cn / migu.cn），无中转服务器。Cookie 仅保存在本插件隔离存储内，可随时退出登录清除。',
                  },
                ],
              },
            ],
          });
        }

        // ---- 匹配中 / 预览 ----
        else if (phase === 'matching' || phase === 'ready') {
          if (phase === 'matching') {
            const matchedNow = previewItems.filter((it) => it.match && it.match.hash).length;
            sections.push({
              blocks: [
                {
                  type: 'hero-banner',
                  title: playlistName || '正在匹配曲库',
                  subtitle: `${sourceLabel} · 已扫描 ${matchedChecked}/${sourceTracks.length} 首`,
                  badge: `命中 ${matchedNow} 首`,
                  tone: 'indigo',
                  primaryAction: { label: '暂停并保存断点', action: 'stopTask', allowWhileBusy: true },
                },
                {
                  type: 'progress',
                  label: '正在 4 路并发智能匹配曲库与时长',
                  current: matchedChecked,
                  total: Math.max(1, sourceTracks.length),
                  detail: '每完成 25 首自动保存一次防丢快照',
                },
              ],
            });
          } else if (swapTargetIdx >= 0 && previewItems[swapTargetIdx]) {
            const targetItem = previewItems[swapTargetIdx];
            sections.push({
              title: '单曲替换纠错',
              blocks: [
                {
                  type: 'hero-banner',
                  title: `${targetItem.source.title}`,
                  subtitle: `原歌单歌手：${targetItem.source.artist || '未知'}${targetItem.source.durationSec ? ` · ${formatDuration(targetItem.source.durationSec)}` : ''}`,
                  badge: targetItem.match ? '已匹配可替换' : '手动补全',
                  tone: 'rose',
                  primaryAction: { label: '返回预览清单', action: 'closeSwapWorkbench' },
                },
                {
                  type: 'search-bar',
                  id: 'swapQueryInput',
                  placeholder: '调整关键词搜酷狗候选版本…',
                  value: swapQuery,
                  submitLabel: swapSearching ? '搜索中' : '搜索候选',
                  action: 'runSwapSearch',
                  clearAction: 'runSwapSearch',
                },
                {
                  type: 'track-list',
                  emptyText: swapSearching ? '正在拉取候选结果…' : '暂无候选，请尝试删减括号副标题再搜',
                  items: swapCandidates.map((cand, ci) => ({
                    id: `${cand.hash || ci}`,
                    title: cand.title || '未知歌曲',
                    artist: cand.artist || '未知歌手',
                    album: cand.album || '',
                    coverUrl: cand.coverUrl || '',
                    badge: '点击选用',
                    badgeTone: 'accent',
                    durationText: formatDuration(cand.duration),
                    action: 'applySwapCandidate',
                    payload: { index: ci },
                  })),
                },
              ],
            });
          } else {
            const stats = computePreviewStats();
            sections.push({
              blocks: [
                {
                  type: 'hero-banner',
                  title: playlistName || '核对导入清单',
                  subtitle: truncatedFromTotal
                    ? `原歌单共 ${truncatedFromTotal} 首，已载入前 ${MAX_IMPORT_TRACKS} 首`
                    : directHashMode
                      ? `${sourceLabel} · 酷狗哈希直拷，无需重新匹配`
                      : `${sourceLabel} · 点击任意歌曲可勾选剔除或替换版本`,
                  badge: `共 ${sourceTracks.length} 首`,
                  tone: 'indigo',
                  stats: [
                    { label: directHashMode ? '原样直拷' : '精准匹配', value: `${stats.matchedCount}` },
                    { label: '待确认/未找到', value: `${stats.reviewCount + stats.unmatchedCount}` },
                    { label: '将写入歌单', value: `${stats.selectedCount}` },
                  ],
                  primaryAction: {
                    label: `确认导入 ${stats.selectedCount} 首`,
                    action: 'confirmImport',
                    disabled: !stats.selectedCount,
                  },
                  secondaryAction: {
                    label: '队列试听',
                    action: 'playPreviewSongs',
                    disabled: !stats.selectedCount,
                  },
                },
              ],
            });

            const targetChips = [
              { id: 'target-new', label: '+ 新建云端歌单', active: targetPlaylistMode === 'new', action: 'setTargetMode', payload: { mode: 'new' } },
              ...userPlaylists.slice(0, 12).map((p) => {
                const pid = p.listId || p.id;
                return {
                  id: `pl-${pid}`,
                  label: p.name,
                  count: p.trackCount,
                  active: targetPlaylistMode === 'existing' && selectedPlaylistId === pid,
                  action: 'selectExistingTarget',
                  payload: { listId: pid },
                };
              }),
            ];
            sections.push({
              title: '目标歌单归宿',
              blocks: [
                { type: 'filter-chips', items: targetChips },
                ...(targetPlaylistMode === 'new'
                  ? [
                      {
                        type: 'text-input',
                        id: 'playlistName',
                        label: '新歌单名称',
                        placeholder: '输入云端歌单标题',
                        value: playlistName,
                        submitLabel: '确认',
                        action: 'renamePlaylist',
                      },
                    ]
                  : []),
              ],
            });

            const filtered = getFilteredPreviewItems();
            const shown = filtered.slice(0, previewLimit);
            sections.push({
              title: '曲目核对列表',
              blocks: [
                {
                  type: 'filter-chips',
                  items: [
                    { id: 'pf-all', label: '全部', count: previewItems.length, active: previewFilter === 'all', action: 'setPreviewFilter', payload: { filter: 'all' } },
                    { id: 'pf-sel', label: '将导入', count: stats.selectedCount, active: previewFilter === 'selected', action: 'setPreviewFilter', payload: { filter: 'selected' } },
                    { id: 'pf-rev', label: '低置信待确认', count: stats.reviewCount, active: previewFilter === 'review', action: 'setPreviewFilter', payload: { filter: 'review' } },
                    { id: 'pf-unm', label: '未找到', count: stats.unmatchedCount, active: previewFilter === 'unmatched', action: 'setPreviewFilter', payload: { filter: 'unmatched' } },
                  ],
                },
                {
                  type: 'search-bar',
                  id: 'previewSearch',
                  placeholder: '筛选歌名或歌手…',
                  value: previewKeyword,
                  submitLabel: '过滤',
                  action: 'setPreviewKeyword',
                  clearAction: 'setPreviewKeyword',
                },
                {
                  type: 'track-list',
                  emptyText: '当前筛选条件下无曲目',
                  items: shown.map((it) => {
                    const hasMatch = Boolean(it.match && it.match.hash);
                    const isLow = hasMatch && it.score < 62;
                    return {
                      id: `pv-${it.index}`,
                      title: hasMatch ? it.match.title : it.source.title,
                      artist: hasMatch ? `${it.match.artist}` : `${it.source.artist || '未知歌手'} · 原单未命中`,
                      coverUrl: (it.match && it.match.coverUrl) || '',
                      checked: hasMatch ? it.included : false,
                      badge: !hasMatch ? '未命中' : isLow ? '待核对' : directHashMode ? '直拷' : '已匹配',
                      badgeTone: !hasMatch ? 'warning' : isLow ? 'accent' : 'success',
                      durationText: formatDuration((it.match && it.match.duration) || it.source.durationSec),
                      action: hasMatch ? 'toggleIncludeItem' : 'openSwapWorkbench',
                      payload: { index: it.index },
                      secondaryAction: {
                        label: hasMatch ? '替换' : '补搜',
                        icon: 'search',
                        action: 'openSwapWorkbench',
                        payload: { index: it.index },
                      },
                    };
                  }),
                },
                ...(filtered.length > shown.length
                  ? [
                      {
                        type: 'button-row',
                        buttons: [
                          {
                            id: 'morePreview',
                            label: `展开更多（还有 ${filtered.length - shown.length} 首）`,
                            action: 'expandPreview',
                            variant: 'secondary',
                          },
                        ],
                      },
                    ]
                  : []),
                {
                  type: 'button-row',
                  buttons: [
                    { id: 'resetInput', label: '重新选择来源', action: 'resetToInput', variant: 'secondary' },
                    { id: 'toggleAllSel', label: '全选所有已匹配', action: 'selectAllMatched', variant: 'secondary' },
                  ],
                },
              ],
            });
          }
        }

        // ---- 写入 / 完成 ----
        else if (phase === 'importing') {
          sections.push({
            blocks: [
              {
                type: 'hero-banner',
                title: `正在写入「${writeTargetLabel || playlistName}」`,
                subtitle: '30 首/批云端分片同步，超限自动新建分卷',
                badge: '云端写入中',
                tone: 'indigo',
              },
              { type: 'progress', label: '同步进度', current: writeDone, total: Math.max(1, writeTotal) },
            ],
          });
        } else if (phase === 'done') {
          const missedCount = previewItems.filter((it) => !it.match || !it.match.hash).length;
          sections.push({
            blocks: [
              {
                type: 'hero-banner',
                title: '迁入完成',
                subtitle: lastImportedSummary,
                badge: '已完成',
                tone: 'emerald',
                primaryAction: createdPlaylistId
                  ? { label: '立即打开新歌单', action: 'openCreatedPlaylist' }
                  : { label: '继续导入新歌单', action: 'resetToInput' },
                secondaryAction: { label: '播放导入歌曲', action: 'playLastImported' },
              },
              {
                type: 'button-row',
                buttons: [
                  ...(missedCount > 0
                    ? [{ id: 'copyMiss', label: `复制未匹配清单 (${missedCount})`, action: 'copyUnmatched', variant: 'secondary' }]
                    : []),
                  { id: 'nextImport', label: '再导一张歌单', action: 'resetToInput', variant: 'primary' },
                ],
              },
            ],
          });
        }

        if (history.length > 0 && (phase === 'source' || phase === 'done')) {
          sections.push({
            blocks: [
              {
                type: 'collapsible',
                id: 'importHistory',
                title: '最近导入记录',
                summary: `${history.length} 条`,
                blocks: [
                  {
                    type: 'steps',
                    items: history.slice(0, 5).map((h) => ({
                      label: h.name || '导入歌单',
                      status: 'success',
                      detail: `${h.matched}/${h.total} · ${h.source || ''} · ${h.at}`,
                    })),
                  },
                ],
              },
            ],
          });
        }

        return { sections };
      },

      async onAction(action, payload) {
        if (action === 'switchPlatform') {
          const pid = String((payload && payload.id) || (payload && payload.value) || 'netease');
          if (!PLATFORM_META[pid]) return;
          platform = pid;
          errorMessage = '';
          accountError = '';
          accountPlaylists = [];
          cookieInput = '';
          linkInput = '';
          qrInput = '';
          qrResult = null;
          if (pid === 'kugou' && !hostPlaylists.length) void loadHostPlaylists();
          if (PLATFORM_META[pid].mode === 'account' && accounts[pid] && !accountPlaylists.length) {
            void refreshAccountPlaylists();
          }
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'loginAccount') {
          await doLogin((payload && payload.value) || cookieInput);
          return;
        }
        if (action === 'copyLoginUrl') {
          const url = (PLATFORM_META[platform] && PLATFORM_META[platform].loginUrl) || '';
          if (!url) {
            ctx.ui.toast('该平台无需网页登录，直接粘贴歌单链接即可');
            return;
          }
          await ctx.ui.copy(url);
          ctx.ui.toast(`已复制登录网址：${url}（到浏览器粘贴打开即可）`, 3600);
          return;
        }
        if (action === 'logoutPlatform') {
          delete accounts[platform];
          await saveAccounts();
          accountPlaylists = [];
          accountError = '';
          ctx.ui.toast('已退出并清除本机保存的 Cookie');
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'refreshAccountPlaylists') {
          await refreshAccountPlaylists();
          return;
        }
        if (action === 'refreshHostPlaylists') {
          await loadHostPlaylists();
          return;
        }
        if (action === 'importAccountPlaylist') {
          await importAccountPlaylist(Number((payload && payload.index) ?? -1));
          return;
        }
        if (action === 'importKugouHostPlaylist') {
          await importKugouHostPlaylist(Number((payload && payload.index) ?? -1));
          return;
        }
        if (action === 'openHostPlaylist') {
          const p = hostPlaylists[Number((payload && payload.index) ?? -1)];
          if (p && ctx.ui.openPlaylist) ctx.ui.openPlaylist(p.listId || p.id);
          return;
        }
        if (action === 'startLinkImport') {
          await runLinkImport((payload && payload.value) || linkInput);
          return;
        }
        if (action === 'startTextImport') {
          await runTextImport((payload && payload.value) || textInput);
          return;
        }
        if (action === 'generateQr') {
          const raw = String((payload && payload.value) || qrInput || linkInput || '').trim();
          if (!raw) {
            ctx.ui.toast('请先粘贴歌单链接或分享文本');
            return;
          }
          const uri = buildQrUri(raw);
          if (!uri) {
            ctx.ui.toast('内容过长或无法生成二维码，缩短链接后再试');
            return;
          }
          qrInput = raw;
          qrResult = { url: raw, uri };
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'stopTask') {
          stopRequested = true;
          ctx.ui.toast('已请求停止并保留当前进度');
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'resumeCheckpoint' && savedCheckpoint) {
          const mySeq = ++runSeq;
          stopRequested = false;
          platform = savedCheckpoint.platform || platform;
          sourceLabel = savedCheckpoint.sourceLabel || '断点恢复';
          playlistName = savedCheckpoint.playlistName || '导入歌单';
          sourceTracks = savedCheckpoint.sourceTracks || [];
          directHashMode = Boolean(savedCheckpoint.directHashMode);
          if (directHashMode) {
            previewItems = sourceTracks.map((src, idx) => {
              const prev = savedCheckpoint.results[idx];
              return {
                index: idx,
                source: src,
                match: (prev && prev.match) || null,
                score: Number((prev && prev.score) || 0),
                included: prev ? Boolean(prev.included) : false,
              };
            });
            matchedChecked = sourceTracks.length;
            phase = 'ready';
            await loadUserPlaylistsSilent();
            ctx.ui.refreshPanel();
            return;
          }
          await runMatchLoop(mySeq, Number(savedCheckpoint.cursor || 0), savedCheckpoint.results || []);
          return;
        }
        if (action === 'openCheckpointPreview' && savedCheckpoint) {
          platform = savedCheckpoint.platform || platform;
          sourceLabel = savedCheckpoint.sourceLabel || '断点恢复';
          playlistName = savedCheckpoint.playlistName || '导入歌单';
          sourceTracks = savedCheckpoint.sourceTracks || [];
          directHashMode = Boolean(savedCheckpoint.directHashMode);
          previewItems = sourceTracks.map((src, idx) => {
            const prev = savedCheckpoint.results[idx];
            return {
              index: idx,
              source: src,
              match: (prev && prev.match) || null,
              score: Number((prev && prev.score) || 0),
              included: prev ? Boolean(prev.included) : false,
            };
          });
          matchedChecked = Number(savedCheckpoint.cursor || sourceTracks.length);
          phase = 'ready';
          await loadUserPlaylistsSilent();
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'toggleDedupe') {
          await savePrefs({ dedupeTracks: !prefs.dedupeTracks });
          return;
        }
        if (action === 'togglePrivate') {
          await savePrefs({ createPrivate: !prefs.createPrivate });
          return;
        }
        if (action === 'toggleGentleMode') {
          await savePrefs({ gentleMode: !prefs.gentleMode });
          return;
        }
        if (action === 'toggleIncludeVersions') {
          await savePrefs({ includeVersions: !prefs.includeVersions });
          return;
        }
        if (action === 'setTargetMode') {
          targetPlaylistMode = payload && payload.mode === 'existing' ? 'existing' : 'new';
          if (targetPlaylistMode === 'new') selectedPlaylistId = '';
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'selectExistingTarget') {
          targetPlaylistMode = 'existing';
          selectedPlaylistId = String((payload && payload.listId) || '');
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'renamePlaylist') {
          playlistName = String((payload && payload.value) || '').trim() || playlistName;
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'setPreviewFilter') {
          previewFilter = String((payload && payload.filter) || 'all');
          previewLimit = PREVIEW_PAGE_SIZE;
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'setPreviewKeyword') {
          previewKeyword = String((payload && payload.value) || '').trim();
          previewLimit = PREVIEW_PAGE_SIZE;
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'expandPreview') {
          previewLimit += PREVIEW_PAGE_SIZE;
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'toggleIncludeItem') {
          const idx = Number((payload && payload.index) ?? -1);
          if (previewItems[idx] && previewItems[idx].match) {
            previewItems[idx] = { ...previewItems[idx], included: !previewItems[idx].included };
            ctx.ui.refreshPanel();
          }
          return;
        }
        if (action === 'selectAllMatched') {
          previewItems = previewItems.map((it) => (it.match && it.match.hash ? { ...it, included: true } : it));
          ctx.ui.toast('已勾选全部匹配歌曲');
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'openSwapWorkbench') {
          const idx = Number((payload && payload.index) ?? -1);
          if (previewItems[idx]) {
            swapTargetIdx = idx;
            const s = previewItems[idx].source;
            swapQuery = s.artist ? `${s.title} ${s.artist}` : s.title;
            swapCandidates = [];
            ctx.ui.refreshPanel();
            void searchSwapCandidates(swapQuery);
          }
          return;
        }
        if (action === 'closeSwapWorkbench') {
          swapTargetIdx = -1;
          swapCandidates = [];
          ctx.ui.refreshPanel();
          return;
        }
        if (action === 'runSwapSearch') {
          await searchSwapCandidates((payload && payload.value) || '');
          return;
        }
        if (action === 'applySwapCandidate') {
          const ci = Number((payload && payload.index) ?? -1);
          const cand = swapCandidates[ci];
          if (swapTargetIdx >= 0 && previewItems[swapTargetIdx] && cand && cand.hash) {
            previewItems[swapTargetIdx] = {
              ...previewItems[swapTargetIdx],
              match: cand,
              score: 100,
              included: true,
            };
            ctx.ui.haptic('success');
            ctx.ui.toast(`已替换为「${cand.title}」`);
            swapTargetIdx = -1;
            swapCandidates = [];
            ctx.ui.refreshPanel();
          }
          return;
        }
        if (action === 'confirmImport') {
          await executeImportConfirm();
          return;
        }
        if (action === 'playPreviewSongs') {
          const list = collectSelectedSongs();
          if (list.length && ctx.player && ctx.player.playTracks) await ctx.player.playTracks(list, 0);
          return;
        }
        if (action === 'playLastImported') {
          if (lastImportedSongs.length && ctx.player && ctx.player.playTracks) {
            await ctx.player.playTracks(lastImportedSongs, 0);
          }
          return;
        }
        if (action === 'openCreatedPlaylist') {
          if (createdPlaylistId && ctx.ui.openPlaylist) ctx.ui.openPlaylist(createdPlaylistId);
          return;
        }
        if (action === 'copyUnmatched') {
          const missed = previewItems
            .filter((it) => !it.match || !it.match.hash)
            .map((it) => (it.source.artist ? `${it.source.title} - ${it.source.artist}` : it.source.title));
          if (missed.length) {
            await ctx.ui.copy(missed.join('\n'));
            ctx.ui.toast(`已复制 ${missed.length} 首未匹配曲目清单`);
          }
          return;
        }
        if (action === 'resetToInput') {
          phase = 'source';
          errorMessage = '';
          swapTargetIdx = -1;
          directHashMode = false;
          qrInput = '';
          qrResult = null;
          ctx.ui.refreshPanel();
        }
      },
    });

    ctx.log('info', '全源导入插件已就绪：网易云 / QQ / 汽水 / Apple / 酷狗 / 酷我 / 波点 / 咪咕 / 番茄(文本)');
  },

  teardown() {
    // 无定时器与后台任务，无需额外释放
  },
});