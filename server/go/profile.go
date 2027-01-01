package main

import (
	"encoding/json"
	"strings"
	"unicode"
	"unicode/utf8"
)

// Encoded once per change. Sharing the immutable pointer with recipient
// stamps makes profile-only edits visible without changing movement sequences.
type profile struct {
	Name      string `json:"name"`
	Character string `json:"character"`
	encoded   []byte
}

var resetProfile = []byte(`{"name":"","character":""}`)

func (v *profile) payload() []byte {
	if v == nil {
		return resetProfile
	}
	return v.encoded
}

// The browser submits a canonical name. Don't silently transform a different
// name from the one the player saw, including control or invisible characters.
func validName(s string) bool {
	if utf8.RuneCountInString(s) > 20 || strings.HasSuffix(s, " ") || strings.Contains(s, "  ") {
		return false
	}
	for i, r := range s {
		// The L/N/M allowlist already excludes format characters. Reject
		// invisible letters and marks too, including Hangul fillers and CGJ.
		if unicode.Is(unicode.Other_Default_Ignorable_Code_Point, r) || unicode.Is(unicode.Variation_Selector, r) {
			return false
		}
		if unicode.IsLetter(r) || unicode.IsNumber(r) {
			continue
		}
		if i == 0 || !(unicode.IsMark(r) || strings.ContainsRune(" ._-'’", r)) {
			return false
		}
	}
	return true
}

// Keep in sync with src/characters.js. Empty fields restore seat defaults.
func validCharacter(id string) bool {
	switch id {
	case "", "f04", "f05", "f07", "f09", "f14", "f21", "f22", "m04", "m06", "m07", "m09", "m11", "m16", "m17", "m20", "m21", "m22":
		return true
	}
	return false
}

// Consume profile messages separately from chat, including invalid updates.
// Both fields are required. A null or missing value must never reset a peer.
func (w *world) handleProfile(p *player, data []byte) bool {
	var msg map[string]json.RawMessage
	if json.Unmarshal(data, &msg) != nil || msg["profile"] == nil {
		return false
	}
	var fields map[string]*string
	if len(msg) != 1 || !utf8.Valid(data) || json.Unmarshal(msg["profile"], &fields) != nil ||
		len(fields) != 2 || fields["name"] == nil || fields["character"] == nil {
		return true
	}
	name, character := *fields["name"], *fields["character"]
	if !validName(name) || !validCharacter(character) {
		return true
	}
	w.mu.Lock()
	defer w.mu.Unlock()
	if _, active := w.players[p]; !active || p.seq == 0 {
		return true
	}
	if name == "" && character == "" {
		p.profile = nil
	} else if p.profile == nil || p.profile.Name != name || p.profile.Character != character {
		v := &profile{Name: name, Character: character}
		v.encoded, _ = json.Marshal(v)
		p.profile = v
	}
	return true
}
