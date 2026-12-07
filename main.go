// Mochi registers its pictures once per connection. TECHO5 owns audio and playback.
package main

import (
	"context"
	"embed"
	"encoding/json"
	"fmt"
	"log"
	"os"
	"time"

	"github.com/HuskerMinion/techo5/echod/pkg/addonapi"
)

//go:embed frames/*.png pack.json
var artwork embed.FS

func run() error {
	ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
	defer cancel()
	client, err := addonapi.Dial(ctx, os.Getenv(addonapi.EnvSocket))
	if err != nil {
		return err
	}
	defer client.Close()
	data, err := artwork.ReadFile("pack.json")
	if err != nil {
		return err
	}
	var pack addonapi.TurnPack
	if err := json.Unmarshal(data, &pack); err != nil {
		return err
	}
	entries, err := artwork.ReadDir("frames")
	if err != nil {
		return err
	}
	for _, entry := range entries {
		filename := entry.Name()
		data, err := artwork.ReadFile("frames/" + filename)
		if err != nil {
			return err
		}
		name := filename[:len(filename)-len(".png")]
		if _, err := client.PutTurnFrame(ctx, name, data); err != nil {
			return fmt.Errorf("%s: %w", name, err)
		}
		time.Sleep(100 * time.Millisecond)
	}
	if err := client.SetTurnPack(ctx, pack); err != nil {
		return err
	}
	cancel()
	log.Printf("Mochi bereit (%d Bilder)", len(entries))
	for {
		select {
		case <-client.Events():
		case <-client.Done():
			return nil
		}
	}
}

func main() {
	if err := run(); err != nil {
		log.Fatal(err)
	}
}
