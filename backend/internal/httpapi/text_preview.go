package httpapi

import (
	"bytes"
	"io"
	"net/http"
	"strconv"
	"strings"
	"unicode"
	"unicode/utf8"
)

const maxTextPreviewBytes = 512 * 1024
const textPreviewChunkBytes = 64 * 1024

type textPreviewResponse struct {
	Text       string `json:"text"`
	NextOffset int64  `json:"nextOffset,omitempty"`
}

func (a *api) previewTextFile(w http.ResponseWriter, r *http.Request) {
	item, err := a.ownedItem(r)
	if err != nil || item.Type != "file" {
		fail(w, http.StatusNotFound, "Файл не найден")
		return
	}
	offsetParam, paged := r.URL.Query()["offset"]
	var offset int64
	if paged {
		if len(offsetParam) != 1 {
			fail(w, http.StatusBadRequest, "Укажите одно смещение в файле.")
			return
		}
		offset, err = strconv.ParseInt(offsetParam[0], 10, 64)
		if err != nil || offset < 0 || (offset > 0 && offset >= item.Size) {
			fail(w, http.StatusBadRequest, "Смещение выходит за пределы файла.")
			return
		}
	}
	if !paged && item.Size > maxTextPreviewBytes {
		fail(w, http.StatusRequestEntityTooLarge, "Для предпросмотра файл должен быть не больше 512 КиБ. Скачайте его, чтобы открыть.")
		return
	}

	file, err := a.files.Open(item.StorageKey)
	if err != nil {
		fail(w, http.StatusNotFound, "Файл отсутствует в хранилище")
		return
	}
	defer file.Close()

	limit := maxTextPreviewBytes
	if paged {
		limit = textPreviewChunkBytes
	}
	data, err := io.ReadAll(io.NewSectionReader(file, offset, int64(limit+1)))
	if err != nil {
		fail(w, http.StatusInternalServerError, "Не удалось прочитать файл. Попробуйте ещё раз.")
		return
	}
	if !paged && len(data) > limit {
		fail(w, http.StatusRequestEntityTooLarge, "Для предпросмотра файл должен быть не больше 512 КиБ. Скачайте его, чтобы открыть.")
		return
	}
	var nextOffset int64
	if paged && len(data) > limit {
		end := textPreviewChunkEnd(data, limit)
		nextOffset = offset + int64(end)
		data = data[:end]
	}
	if (offset == 0 && !strings.HasPrefix(http.DetectContentType(data), "text/")) || !isPreviewableText(data) {
		fail(w, http.StatusUnsupportedMediaType, "Предпросмотр доступен для текстовых файлов в UTF-8. Скачайте файл, чтобы открыть его.")
		return
	}
	result := textPreviewResponse{Text: string(data), NextOffset: nextOffset}
	if offset == 0 {
		result.Text = strings.TrimPrefix(result.Text, "\ufeff")
	}
	w.Header().Set("X-Content-Type-Options", "nosniff")
	respond(w, http.StatusOK, result)
}

// Prefer a nearby newline. Very long lines are split at a UTF-8 boundary.
func textPreviewChunkEnd(data []byte, limit int) int {
	if newline := bytes.LastIndexByte(data[limit/2:limit], '\n'); newline >= 0 {
		return limit/2 + newline + 1
	}
	end := limit
	for end > limit-utf8.UTFMax && !utf8.RuneStart(data[end]) {
		end--
	}
	if data[end-1] == '\r' && data[end] == '\n' {
		end--
	}
	return end
}

func isPreviewableText(data []byte) bool {
	if !utf8.Valid(data) {
		return false
	}
	for len(data) > 0 {
		char, size := utf8.DecodeRune(data)
		if unicode.IsControl(char) && char != '\n' && char != '\r' && char != '\t' && char != '\f' {
			return false
		}
		data = data[size:]
	}
	return true
}
