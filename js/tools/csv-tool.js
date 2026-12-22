document.addEventListener('DOMContentLoaded', function() {
    const csvInput = document.getElementById('csv-input');
    const uploadBtn = document.getElementById('csv-upload-btn');
    const fileInput = document.getElementById('csv-file-input');
    const fileNameEl = document.getElementById('csv-file-name');
    const inputDelimiterSelect = document.getElementById('csv-input-delimiter');
    const inputCustomDelimiterInput = document.getElementById('csv-input-delimiter-custom');
    const outputDelimiterSelect = document.getElementById('csv-output-delimiter');
    const outputCustomDelimiterInput = document.getElementById('csv-output-delimiter-custom');
    const validateBtn = document.getElementById('csv-validate-btn');
    const alignBtn = document.getElementById('csv-align-btn');
    const clearBtn = document.getElementById('csv-clear-btn');
    const downloadBtn = document.getElementById('csv-download-btn');
    const statusPanel = document.getElementById('csv-status-panel');
    const statusIcon = document.getElementById('csv-status-icon');
    const statusSummary = document.getElementById('csv-status-summary');
    const errorList = document.getElementById('csv-error-list');
    const alignedBadge = document.getElementById('csv-aligned-badge');

    const DELIMITER_MAP = {
        auto: '',
        comma: ',',
        semicolon: ';',
        tab: '\t',
        pipe: '|'
    };

    const DELIMITER_LABELS = {
        ',': 'Comma (,)',
        ';': 'Semicolon (;)',
        '\t': 'Tab (\\t)',
        '|': 'Pipe (|)'
    };

    const MAX_DISPLAYED_ERRORS = 50;

    const state = {
        cleanData: null,
        detectedDelimiter: ',',
        isAligned: false,
        lastAlignedText: '',
        sourceFileName: null
    };

    let lastAppliedOutputKey = 'comma';
    let lastAppliedOutputCustom = '';

    function isPapaAvailable() {
        if (typeof window.Papa === 'undefined') {
            renderStatus({
                isValid: false,
                summary: 'Error: Papa Parse library failed to load. Check your internet connection.',
                errors: []
            });
            return false;
        }
        return true;
    }

    function normalizeRawText(text) {
        return text.replace(/^\uFEFF/, '');
    }

    function isValidCustomDelimiter(char) {
        return typeof char === 'string' && char.length === 1 && char !== '\n' && char !== '\r' && char !== '"';
    }

    function getInputDelimiter() {
        const key = inputDelimiterSelect.value;
        if (key === 'auto') return '';
        if (key === 'custom') return inputCustomDelimiterInput.value;
        return DELIMITER_MAP[key] ?? '';
    }

    function getOutputDelimiter() {
        const key = outputDelimiterSelect.value;
        if (key === 'custom') {
            return isValidCustomDelimiter(outputCustomDelimiterInput.value) ? outputCustomDelimiterInput.value : null;
        }
        return DELIMITER_MAP[key] ?? ',';
    }

    function getDelimiterLabel(char) {
        return DELIMITER_LABELS[char] ?? 'Custom (' + char + ')';
    }

    function parseCsv(rawText, delimiterChar) {
        const delimiter = delimiterChar ?? '';
        const normalized = normalizeRawText(rawText);
        const results = Papa.parse(normalized, {
            delimiter,
            delimitersToGuess: [',', ';', '\t', '|'],
            header: false,
            dynamicTyping: false,
            skipEmptyLines: 'greedy',
            quoteChar: '"',
            escapeChar: '"'
        });

        const syntaxErrors = results.errors.filter(function(err) {
            if (err.code === 'UndetectableDelimiter' && results.data.length > 0 && results.data[0].length === 1) {
                return false;
            }
            return true;
        }).map(function(err) {
            return {
                row: err.row !== undefined ? err.row + 1 : null,
                message: err.message
            };
        });

        const columnErrors = [];
        if (results.data.length > 0) {
            const expectedCols = results.data[0].length;
            for (let i = 1; i < results.data.length; i++) {
                if (results.data[i].length !== expectedCols) {
                    columnErrors.push({
                        row: i + 1,
                        message: 'Expected ' + expectedCols + ' columns, found ' + results.data[i].length
                    });
                }
            }
        }

        const resolvedDelimiter = results.meta.delimiter || delimiter || ',';
        const ok = syntaxErrors.length === 0 && columnErrors.length === 0 && results.data.length > 0;

        return {
            ok: ok,
            data: results.data,
            delimiter: resolvedDelimiter,
            syntaxErrors: syntaxErrors,
            columnErrors: columnErrors
        };
    }

    function renderStatus({ isValid, summary, errors = [] }) {
        statusPanel.hidden = false;
        statusPanel.classList.remove('is-valid', 'is-invalid');
        statusPanel.classList.add(isValid ? 'is-valid' : 'is-invalid');

        statusIcon.textContent = isValid ? '✓' : '✕';
        statusSummary.textContent = summary;

        if (errors.length > 0) {
            errorList.hidden = false;
            errorList.innerHTML = '';
            const displayed = errors.slice(0, MAX_DISPLAYED_ERRORS);
            displayed.forEach(function(err) {
                const li = document.createElement('li');
                const prefix = err.row !== null ? 'Row ' + err.row + ': ' : '';
                li.textContent = prefix + err.message;
                errorList.appendChild(li);
            });
            if (errors.length > MAX_DISPLAYED_ERRORS) {
                const li = document.createElement('li');
                li.textContent = '...and ' + (errors.length - MAX_DISPLAYED_ERRORS) + ' more errors';
                errorList.appendChild(li);
            }
        } else {
            errorList.hidden = true;
            errorList.innerHTML = '';
        }
    }

    function clearStatus() {
        statusPanel.hidden = true;
        statusPanel.classList.remove('is-valid', 'is-invalid');
        errorList.hidden = true;
        errorList.innerHTML = '';
    }

    function handleFileUpload(file) {
        if (!file) return;

        const nameLower = file.name.toLowerCase();
        const isValidExt = nameLower.endsWith('.csv') || nameLower.endsWith('.txt');
        const isValidMime = file.type === 'text/csv' || file.type === 'text/plain' || file.type === '';

        if (!isValidExt || !isValidMime) {
            renderStatus({
                isValid: false,
                summary: 'Invalid file type. Upload a .csv or .txt file.',
                errors: []
            });
            return;
        }

        const reader = new FileReader();
        reader.onload = function(e) {
            let text = e.target.result;
            text = normalizeRawText(text);
            csvInput.value = text;
            state.sourceFileName = file.name;
            fileNameEl.textContent = file.name;
            state.isAligned = false;
            state.cleanData = null;
            state.lastAlignedText = '';
            alignedBadge.hidden = true;
            csvInput.classList.remove('error');
            validateCsv();
        };
        reader.onerror = function() {
            renderStatus({
                isValid: false,
                summary: 'Error: Could not read file.',
                errors: []
            });
        };
        reader.readAsText(file, 'UTF-8');

        fileInput.value = '';
    }

    function validateCsv() {
        if (!isPapaAvailable()) return;

        if (!csvInput.value.trim()) {
            renderStatus({
                isValid: false,
                summary: 'No CSV data provided. Paste text or upload a file.',
                errors: []
            });
            csvInput.classList.add('error');
            return;
        }

        csvInput.classList.remove('error');

        let result;
        if (state.isAligned && csvInput.value === state.lastAlignedText && state.cleanData) {
            result = {
                ok: true,
                data: state.cleanData,
                delimiter: state.detectedDelimiter,
                syntaxErrors: [],
                columnErrors: []
            };
        } else {
            result = parseCsv(csvInput.value, getInputDelimiter());
        }

        if (result.ok) {
            state.detectedDelimiter = result.delimiter;
            renderStatus({
                isValid: true,
                summary: 'Valid CSV — ' + result.data.length + ' rows, ' + result.data[0].length + ' columns, delimiter: ' + getDelimiterLabel(result.delimiter),
                errors: []
            });
        } else {
            const allErrors = result.syntaxErrors.concat(result.columnErrors);
            renderStatus({
                isValid: false,
                summary: 'Invalid CSV — ' + allErrors.length + ' error(s) found',
                errors: allErrors
            });
        }
    }

    function formatCellForCsv(cell, delimiter) {
        const str = cell == null ? '' : String(cell);
        if (str.indexOf(delimiter) !== -1 || str.indexOf('"') !== -1 || str.indexOf('\r') !== -1 || str.indexOf('\n') !== -1) {
            return '"' + str.replace(/"/g, '""') + '"';
        }
        return str;
    }

    function alignColumns() {
        if (!isPapaAvailable()) return;

        if (!csvInput.value.trim()) {
            renderStatus({
                isValid: false,
                summary: 'No CSV data to align. Paste text or upload a file.',
                errors: []
            });
            return;
        }

        let data;
        let delim;

        if (state.isAligned && csvInput.value === state.lastAlignedText && state.cleanData) {
            data = state.cleanData;
            delim = state.detectedDelimiter;
        } else {
            const result = parseCsv(csvInput.value, getInputDelimiter());
            if (result.syntaxErrors.length > 0) {
                renderStatus({
                    isValid: false,
                    summary: 'Cannot align: ' + result.syntaxErrors.length + ' syntax error(s) found',
                    errors: result.syntaxErrors
                });
                return;
            }
            data = result.data;
            delim = result.delimiter;
            state.cleanData = data;
            state.detectedDelimiter = delim;
        }

        const formattedRows = data.map(function(row) {
            return row.map(function(cell) {
                return formatCellForCsv(cell, delim);
            });
        });

        const maxCols = formattedRows.reduce(function(max, row) {
            return Math.max(max, row.length);
        }, 0);

        const colWidths = new Array(maxCols).fill(0);
        for (const row of formattedRows) {
            for (let c = 0; c < row.length; c++) {
                if (row[c].length > colWidths[c]) colWidths[c] = row[c].length;
            }
        }

        const sep = delim === '\t' ? delim : delim + ' ';
        const alignedLines = formattedRows.map(function(row) {
            return row.map(function(cell, c) {
                if (c < row.length - 1) {
                    return cell.padEnd(colWidths[c], ' ');
                }
                return cell;
            }).join(sep);
        });

        const alignedText = alignedLines.join('\n');
        csvInput.value = alignedText;
        state.isAligned = true;
        state.lastAlignedText = alignedText;
        alignedBadge.hidden = false;

        renderStatus({
            isValid: true,
            summary: 'Columns aligned — ' + data.length + ' rows, ' + maxCols + ' columns',
            errors: []
        });
    }

    function downloadCsv() {
        if (!isPapaAvailable()) return;

        if (!csvInput.value.trim()) {
            renderStatus({
                isValid: false,
                summary: 'No CSV data to download.',
                errors: []
            });
            return;
        }

        let dataToExport;

        if (state.isAligned && csvInput.value === state.lastAlignedText && state.cleanData) {
            dataToExport = state.cleanData;
        } else {
            const result = parseCsv(csvInput.value, getInputDelimiter());
            if (result.syntaxErrors.length > 0) {
                renderStatus({
                    isValid: false,
                    summary: 'Cannot download: ' + result.syntaxErrors.length + ' syntax error(s) found',
                    errors: result.syntaxErrors
                });
                return;
            }
            dataToExport = result.data.map(function(row) {
                return row.map(function(cell) {
                    return cell == null ? '' : String(cell).trim();
                });
            });
        }

        const outputDelimiter = getOutputDelimiter();
        if (outputDelimiter === null) {
            renderStatus({
                isValid: false,
                summary: 'Invalid custom delimiter: enter exactly one character (not newline or quote).',
                errors: []
            });
            return;
        }
        const csvString = Papa.unparse(dataToExport, { delimiter: outputDelimiter, newline: '\n' });

        let fileName;
        if (state.sourceFileName) {
            const base = state.sourceFileName.replace(/\.[^/.]+$/, '');
            fileName = base + '-converted.csv';
        } else {
            fileName = 'converted.csv';
        }

        const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    function findUnquotedDelimiterRows(rawText, targetDelimiter) {
        const normalized = normalizeRawText(rawText);
        const errors = [];
        let inQuotes = false;
        let row = 1;
        let rowHasMatch = false;

        for (let i = 0; i < normalized.length; i++) {
            const ch = normalized[i];
            if (ch === '"') {
                if (inQuotes && normalized[i + 1] === '"') {
                    i++;
                } else {
                    inQuotes = !inQuotes;
                }
            } else if (!inQuotes && (ch === '\n' || ch === '\r')) {
                if (ch === '\r' && normalized[i + 1] === '\n') {
                    i++;
                }
                row++;
                rowHasMatch = false;
            } else if (!inQuotes && ch === targetDelimiter && !rowHasMatch) {
                rowHasMatch = true;
                errors.push({
                    row: row,
                    message: 'Unquoted delimiter "' + targetDelimiter + '" found in row. Quote the field or remove the extra delimiter before converting.'
                });
            }
        }

        return errors;
    }

    function clearAll() {
        csvInput.value = '';
        fileInput.value = '';
        fileNameEl.textContent = '';
        inputDelimiterSelect.value = 'auto';
        inputCustomDelimiterInput.value = '';
        inputCustomDelimiterInput.hidden = true;
        outputDelimiterSelect.value = 'comma';
        outputCustomDelimiterInput.value = '';
        outputCustomDelimiterInput.hidden = true;
        lastAppliedOutputKey = 'comma';
        lastAppliedOutputCustom = '';
        state.cleanData = null;
        state.isAligned = false;
        state.lastAlignedText = '';
        state.sourceFileName = null;
        state.detectedDelimiter = ',';
        alignedBadge.hidden = true;
        csvInput.classList.remove('error');
        clearStatus();
        csvInput.focus();
    }

    function restoreOutputSnapshot(snapshot, preserveOutputCustom) {
        outputDelimiterSelect.value = snapshot.outputKey;
        if (!preserveOutputCustom) {
            outputCustomDelimiterInput.value = snapshot.outputCustom;
        }
        outputCustomDelimiterInput.hidden = snapshot.outputKey !== 'custom';
        inputDelimiterSelect.value = snapshot.inputKey;
        inputCustomDelimiterInput.value = snapshot.inputCustom;
        inputCustomDelimiterInput.hidden = snapshot.inputKey !== 'custom';
        csvInput.value = snapshot.textareaValue;
        state.isAligned = snapshot.isAligned;
        state.cleanData = snapshot.cleanData;
        state.detectedDelimiter = snapshot.detectedDelimiter;
        state.lastAlignedText = snapshot.lastAlignedText;
        alignedBadge.hidden = !snapshot.isAligned;
    }

    function applyOutputDelimiterChange() {
        const snapshot = {
            outputKey: lastAppliedOutputKey,
            outputCustom: lastAppliedOutputCustom,
            inputKey: inputDelimiterSelect.value,
            inputCustom: inputCustomDelimiterInput.value,
            textareaValue: csvInput.value,
            isAligned: state.isAligned,
            cleanData: state.cleanData,
            detectedDelimiter: state.detectedDelimiter,
            lastAlignedText: state.lastAlignedText
        };

        if (!csvInput.value.trim()) {
            outputCustomDelimiterInput.hidden = outputDelimiterSelect.value !== 'custom';
            return;
        }

        const isCustom = outputDelimiterSelect.value === 'custom';
        const newChar = isCustom ? outputCustomDelimiterInput.value : DELIMITER_MAP[outputDelimiterSelect.value];

        if (isCustom && !isValidCustomDelimiter(newChar)) {
            renderStatus({
                isValid: false,
                summary: 'Invalid custom delimiter: enter exactly one character (not newline or quote).',
                errors: []
            });
            restoreOutputSnapshot(snapshot, true);
            return;
        }

        let data;
        let currentDelimiter;
        if (state.isAligned && csvInput.value === state.lastAlignedText && state.cleanData) {
            data = state.cleanData;
            currentDelimiter = state.detectedDelimiter;
        } else {
            const result = parseCsv(csvInput.value, getInputDelimiter());
            if (result.syntaxErrors.length > 0 || result.columnErrors.length > 0) {
                const allErrors = result.syntaxErrors.concat(result.columnErrors);
                csvInput.classList.add('error');
                renderStatus({
                    isValid: false,
                    summary: 'Invalid CSV — ' + allErrors.length + ' error(s) found',
                    errors: allErrors
                });
                restoreOutputSnapshot(snapshot, false);
                return;
            }
            data = result.data;
            currentDelimiter = result.delimiter;
        }

        if (newChar !== currentDelimiter) {
            const unquotedErrors = findUnquotedDelimiterRows(csvInput.value, newChar);
            if (unquotedErrors.length > 0) {
                csvInput.classList.add('error');
                renderStatus({
                    isValid: false,
                    summary: 'Cannot convert — ' + unquotedErrors.length + ' row(s) contain unquoted "' + newChar + '"',
                    errors: unquotedErrors
                });
                restoreOutputSnapshot(snapshot, false);
                return;
            }
        }

        const convertedText = Papa.unparse(data, { delimiter: newChar, newline: '\n' });
        const roundTrip = parseCsv(convertedText, newChar);

        if (roundTrip.syntaxErrors.length > 0 || roundTrip.columnErrors.length > 0) {
            const errors = roundTrip.syntaxErrors.concat(roundTrip.columnErrors);
            renderStatus({
                isValid: false,
                summary: 'Invalid CSV — ' + errors.length + ' error(s) found',
                errors: errors
            });
            restoreOutputSnapshot(snapshot, false);
            return;
        }

        let firstMismatchRow = null;
        if (roundTrip.data.length !== data.length) {
            firstMismatchRow = Math.min(data.length, roundTrip.data.length) + 1;
        } else {
            outer: for (let i = 0; i < data.length; i++) {
                if (data[i].length !== roundTrip.data[i].length) {
                    firstMismatchRow = i + 1;
                    break outer;
                }
                for (let j = 0; j < data[i].length; j++) {
                    if (data[i][j] !== roundTrip.data[i][j]) {
                        firstMismatchRow = i + 1;
                        break outer;
                    }
                }
            }
        }

        if (firstMismatchRow !== null) {
            renderStatus({
                isValid: false,
                summary: 'Invalid CSV — 1 error(s) found',
                errors: [{ row: firstMismatchRow, message: 'Round-trip mismatch after converting delimiter.' }]
            });
            restoreOutputSnapshot(snapshot, false);
            return;
        }

        csvInput.value = convertedText;
        csvInput.classList.remove('error');
        state.isAligned = false;
        state.lastAlignedText = '';
        alignedBadge.hidden = true;
        state.cleanData = data;
        state.detectedDelimiter = newChar;

        if (isCustom) {
            inputDelimiterSelect.value = 'custom';
            inputCustomDelimiterInput.value = newChar;
            inputCustomDelimiterInput.hidden = false;
        } else {
            inputDelimiterSelect.value = outputDelimiterSelect.value;
            inputCustomDelimiterInput.hidden = true;
        }
        outputCustomDelimiterInput.hidden = !isCustom;
        if (isCustom) {
            outputCustomDelimiterInput.value = newChar;
        }
        lastAppliedOutputKey = isCustom ? 'custom' : outputDelimiterSelect.value;
        lastAppliedOutputCustom = isCustom ? newChar : '';

        renderStatus({
            isValid: true,
            summary: 'Converted — ' + data.length + ' rows, ' + (data[0] ? data[0].length : 0) + ' columns, output delimiter: ' + getDelimiterLabel(newChar),
            errors: []
        });
    }

    uploadBtn.addEventListener('click', function() {
        fileInput.click();
    });

    fileInput.addEventListener('change', function(e) {
        handleFileUpload(e.target.files[0]);
    });

    validateBtn.addEventListener('click', validateCsv);
    alignBtn.addEventListener('click', alignColumns);
    clearBtn.addEventListener('click', clearAll);
    downloadBtn.addEventListener('click', downloadCsv);

    inputDelimiterSelect.addEventListener('change', function() {
        if (inputDelimiterSelect.value === 'custom') {
            inputCustomDelimiterInput.hidden = false;
            inputCustomDelimiterInput.focus();
            if (isValidCustomDelimiter(inputCustomDelimiterInput.value)) {
                validateCsv();
            }
        } else {
            inputCustomDelimiterInput.hidden = true;
            if (csvInput.value.trim()) {
                validateCsv();
            }
        }
    });

    inputCustomDelimiterInput.addEventListener('change', function() {
        if (!isValidCustomDelimiter(inputCustomDelimiterInput.value)) {
            renderStatus({
                isValid: false,
                summary: 'Invalid custom delimiter: enter exactly one character (not newline or quote).',
                errors: []
            });
            return;
        }
        validateCsv();
    });

    outputDelimiterSelect.addEventListener('change', function() {
        if (outputDelimiterSelect.value === 'custom') {
            outputCustomDelimiterInput.hidden = false;
            if (isValidCustomDelimiter(outputCustomDelimiterInput.value) && csvInput.value.trim()) {
                applyOutputDelimiterChange();
            }
            return;
        }
        applyOutputDelimiterChange();
    });

    outputCustomDelimiterInput.addEventListener('change', applyOutputDelimiterChange);

    csvInput.addEventListener('input', function() {
        if (state.isAligned && csvInput.value !== state.lastAlignedText) {
            state.isAligned = false;
            state.lastAlignedText = '';
            alignedBadge.hidden = true;
        }
        state.cleanData = null;
        csvInput.classList.remove('error');
        clearStatus();
    });

    csvInput.addEventListener('dragover', function(e) {
        e.preventDefault();
        csvInput.classList.add('drag-over');
    });

    csvInput.addEventListener('dragleave', function(e) {
        e.preventDefault();
        csvInput.classList.remove('drag-over');
    });

    csvInput.addEventListener('drop', function(e) {
        e.preventDefault();
        csvInput.classList.remove('drag-over');
        handleFileUpload(e.dataTransfer.files[0]);
    });
});
