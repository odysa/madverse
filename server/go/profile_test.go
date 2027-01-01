package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"slices"
	"strconv"
	"strings"
	"testing"
	"time"
	"unicode/utf16"

	"github.com/gorilla/websocket"
)

func TestProfileNames(t *testing.T) {
	for _, s := range []string{
		"", "A", "7", "吴明", "한글 이름", "إياد", "Zo\u0308e", "O'Neal", "D’Arcy A.-_3",
		strings.Repeat("𠀀", 20),
	} {
		if !validName(s) {
			t.Errorf("rejected %q", s)
		}
	}
	for _, s := range []string{
		" ", " A", "A ", "A  B", "A\tB", "A\r", "A\u00a0B", "_A", ".1", "’Lee", "\u0301a",
		"A/B", "A\x00", "A\xff", "<b>", "🦡", "A\u202e", "A\u200d", "A\u2066", "A\u034f",
		"A\u115f", "A\u3164", "A\u17b5", "A\u180b", "A\ufe0f", "A\U000e0100", strings.Repeat("𠀀", 21),
	} {
		if validName(s) {
			t.Errorf("accepted %q", s)
		}
	}
	for _, id := range []string{"", "f04", "f05", "f07", "f09", "f14", "f21", "f22", "m04", "m06", "m07", "m09", "m11", "m16", "m17", "m20", "m21", "m22"} {
		if !validCharacter(id) {
			t.Errorf("unknown character %q", id)
		}
	}
}

const campusProfile = `{"profile":{"name":"林 舟","character":"m20"}}`
const clearProfile = `{"profile":{"name":"","character":""}}`

func TestProfileInput(t *testing.T) {
	w := &world{players: make(map[*player]struct{})}
	p := w.join(1)
	w.handleProfile(p, []byte(campusProfile))
	if p.profile != nil {
		t.Fatal("an inactive seat accepted a profile")
	}
	w.move(p, pose(1, 0, 0, 0))
	w.handleProfile(p, []byte(campusProfile))
	before := p.profile
	if before == nil || before.Name != "林 舟" || before.Character != "m20" {
		t.Fatal("did not save both fields")
	}
	for _, data := range []string{
		campusProfile, `{"profile":null}`, `{"profile":{"name":"New"}}`,
		`{"profile":{"name":null,"character":""}}`, `{"profile":{"name":"A","character":false}}`,
		`{"profile":{"name":"OK","character":"M20"}}`, `{"profile":{"name":"OK","character":"f20"}}`,
		`{"profile":{"name":"A\u200b","character":""}}`, `{"profile":{"name":"A\ud800","character":""}}`,
		`{"profile":{"name":"A` + "\xff" + `","character":""}}`,
		`{"profile":{"name":"New","character":"f05","id":3}}`,
		`{"profile":{"name":"New","character":"f05"},"from":3}`,
	} {
		if !w.handleProfile(p, []byte(data)) || p.profile != before {
			t.Errorf("invalid or duplicate update changed the seat: %s", data)
		}
	}
	if w.handleProfile(p, []byte(`{"chat":"Hello"}`)) || len(p.chat) != 0 {
		t.Fatal("profile handling interfered with chat")
	}
	w.leave(p)
	w.handleProfile(p, []byte(clearProfile))
	if p.profile != before {
		t.Fatal("a departed seat was updated")
	}
}

func queuedPacket(t *testing.T, packets <-chan []byte) []byte {
	t.Helper()
	select {
	case b := <-packets:
		return b
	default:
		t.Fatal("missing packet")
		return nil
	}
}

// An empty expectation means omit the property altogether. An empty object
// advertises the protocol to a newly connected browser.
func checkProfiles(t *testing.T, p *player, want string) {
	t.Helper()
	b := queuedPacket(t, p.out)
	var packet struct{ Profiles json.RawMessage }
	if json.Unmarshal(b, &packet) != nil || string(packet.Profiles) != want {
		t.Fatalf("want profiles %q in %s", want, b)
	}
}

func TestProfileDelivery(t *testing.T) {
	w := &world{players: make(map[*player]struct{})}
	join := func(x int) *player {
		p := w.join(4)
		w.move(p, pose(1, x, 0, 0))
		return p
	}
	now := time.Now()
	step := func() {
		w.broadcast(now)
		now = now.Add(tick)
	}
	a, b, c := join(0), join(100), join(200)
	step()
	checkProfiles(t, a, "{}")
	checkProfiles(t, b, "{}")
	checkProfiles(t, c, "{}")
	w.handleProfile(b, []byte(campusProfile))
	step()
	const named = `{"2":{"name":"林 舟","character":"m20"}}`
	checkProfiles(t, a, named)
	if len(b.out) != 0 || b.seq != 1 {
		t.Fatal("profile echoed to self or altered movement")
	}
	w.handleProfile(b, []byte(campusProfile))
	step()
	if len(a.out) != 0 {
		t.Fatal("duplicate profile caused a stationary update")
	}

	// Change only the look, keeping c's socket backed up. Its queued
	// packet must arrive intact, followed by the latest state on retry.
	w.handleProfile(b, []byte(`{"profile":{"name":"","character":"f07"}}`))
	step()
	const outfit = `{"2":{"name":"","character":"f07"}}`
	checkProfiles(t, a, outfit)
	checkProfiles(t, c, named)
	step()
	checkProfiles(t, c, outfit)

	d := join(400)
	step()
	checkProfiles(t, d, outfit) // full on first snapshot
	checkProfiles(t, a, "")
	w.move(b, pose(2, 300, 0, 0))
	step()
	checkProfiles(t, a, "") // same seat, new sort order
	w.move(b, pose(3, radius+1, 0, 0))
	step()
	checkProfiles(t, a, "")
	w.move(b, pose(4, 300, 0, 0))
	step()
	checkProfiles(t, a, outfit) // retained on the server, forgotten by a

	// The newest reset must also survive backpressure.
	w.handleProfile(b, []byte(campusProfile))
	step()
	w.handleProfile(b, []byte(clearProfile))
	step()
	checkProfiles(t, a, named)
	step()
	checkProfiles(t, a, `{"2":{"name":"","character":""}}`)
	now = now.Add(5 * time.Second)
	step()
	checkProfiles(t, a, "")
}

func TestProfileCrowd(t *testing.T) {
	w := &world{players: make(map[*player]struct{})}
	if strconv.IntSize == 64 {
		// Largest session IDs a JS client can represent.
		var maxSafe int64 = 1<<53 - 1
		w.nextID = int(maxSafe) - nearbyLimit - 1
	}
	frame := []int{2147483647, -358400, -179200, 22000, 3599, 3, -3500, -3500, 31, 255, 1, 0, 2, -9500, -9500, -4500, -180, 100}
	data := []byte(`{"profile":{"name":"` + strings.Repeat("𠀀", 20) + `","character":"m20"}}`)
	p := w.join(nearbyLimit + 1)
	w.move(p, poseAtHeight(1, frame[1], frame[2], frame[3], frame[8]))
	now := time.Now()
	for range nearbyLimit {
		q := w.join(nearbyLimit + 1)
		w.move(q, frame)
		w.handleProfile(q, data)
		// Stress the encoder with every field at maximum width, even
		// though normal fishing poses cannot simultaneously dance.
		q.activity, q.danceUntil = activityLimit, now.Add(6*time.Second)
	}
	w.broadcast(now)
	b := queuedPacket(t, p.out)
	// Older browsers check WebSocket message.length in UTF-16 units.
	n := len(utf16.Encode([]rune(string(b))))
	if n > 23_328 {
		t.Fatalf("legacy client would disconnect at %d characters", n)
	}
	var packet struct {
		Nearby     [][2]json.RawMessage
		Profiles   map[string]profile
		Activities map[string]uint16
	}
	if json.Unmarshal(b, &packet) != nil || len(packet.Nearby) != nearbyLimit || len(packet.Profiles) != nearbyLimit {
		t.Fatal("crowd lost seats or profiles")
	}
	for _, row := range packet.Nearby {
		v, err := decode(row[1])
		if err != nil || !slices.Equal(v, frame) || packet.Profiles[string(row[0])].Character != "m20" ||
			packet.Activities[string(row[0])] != activityLimit {
			t.Fatal("movement row, activity or profile changed")
		}
	}
	w.broadcast(now.Add(5 * time.Second))
	next := queuedPacket(t, p.out)
	if strings.Contains(string(next), `"profiles"`) || strings.Contains(string(next), `"activities"`) {
		t.Fatal("steady-state snapshot repeated optional fields")
	}
	t.Logf("100 profiles: %d UTF-16 units, %d bytes. Next snapshot: %d bytes", n, len(b), len(next))
}

func TestSocketProfile(t *testing.T) {
	w := &world{players: make(map[*player]struct{})}
	remote := w.join(2)
	w.move(remote, pose(1, radius+10, 0, 0))
	handler := w.handler(2, "https://game.example")
	done := make(chan struct{})
	s := httptest.NewServer(http.HandlerFunc(func(rw http.ResponseWriter, r *http.Request) {
		defer close(done)
		handler.ServeHTTP(rw, r)
	}))
	defer s.Close()
	c, _, err := websocket.DefaultDialer.Dial("ws"+strings.TrimPrefix(s.URL, "http")+path, http.Header{"Origin": {"https://game.example"}})
	if err != nil {
		t.Fatal(err)
	}
	// httptest.Close does not wait for upgraded sockets. Finish the
	// handler before a later test starts capturing the shared logger.
	defer func() {
		c.Close()
		select {
		case <-done:
		case <-time.After(3 * time.Second):
			t.Error("socket handler failed to finish")
		}
	}()
	c.SetReadDeadline(time.Now().Add(3 * time.Second))
	if err := c.WriteJSON(pose(1, 0, 0, 0)); err != nil {
		t.Fatal(err)
	}
	var sender *player
	until := time.Now().Add(2 * time.Second)
	for sender == nil && time.Now().Before(until) {
		w.mu.Lock()
		for q := range w.players {
			if q != remote && q.seq != 0 {
				sender = q
			}
		}
		w.mu.Unlock()
		if sender == nil {
			time.Sleep(time.Millisecond)
		}
	}
	if sender == nil {
		t.Fatal("missing socket player")
	}
	w.broadcast(time.Now())
	var first struct {
		Self     int
		Profiles json.RawMessage
		Nearby   []json.RawMessage
	}
	if err := c.ReadJSON(&first); err != nil || first.Self != sender.id || string(first.Profiles) != "{}" || len(first.Nearby) != 0 {
		t.Fatalf("missing capability: %+v, %v", first, err)
	}
	for _, data := range []string{campusProfile, `{"activity":257}`, `{"chat":"Hi"}`} {
		if err := c.WriteMessage(websocket.TextMessage, []byte(data)); err != nil {
			t.Fatal(err)
		}
	}
	select {
	case packet := <-remote.chat:
		if string(packet) != `{"from":2,"chat":"Hi","name":"林 舟"}` {
			t.Fatalf("unexpected offscreen chat %s", packet)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("offscreen chat missing")
	}
	w.mu.Lock()
	activity := sender.activity
	w.mu.Unlock()
	if activity != 257 {
		t.Fatal("socket lost held item")
	}
	w.handleProfile(sender, []byte(`{"profile":{"name":"","character":"m20"}}`))
	w.chat(sender, []byte(`{"chat":"Again"}`), time.Now().Add(3*time.Second))
	if packet := queuedPacket(t, remote.chat); string(packet) != `{"from":2,"chat":"Again"}` {
		t.Fatalf("unnamed chat should match legacy chat: %s", packet)
	}
}
