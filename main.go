// A small shop that can be released with a bug, and the visitors that notice it.
package main

import (
	"encoding/json"
	"fmt"
	"log"
	"math/rand/v2"
	"net/http"
	"os"
	"strconv"
	"sync"
	"time"
)

func number(name string) int { n, _ := strconv.Atoi(os.Getenv(name)); return n }

func main() {
	if len(os.Args) == 4 && os.Args[1] == "visit" {
		seconds, _ := strconv.Atoi(os.Args[3])
		visit(os.Args[2], seconds)
		return
	}
	if os.Getenv("CRASH") != "" {
		log.Fatal("this version cannot start")
	}
	var mu sync.Mutex
	codes, slow := map[int]int{200: 0, 500: 0}, 0
	http.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) { fmt.Fprintln(w, "ok") })
	http.HandleFunc("GET /{$}", func(w http.ResponseWriter, _ *http.Request) {
		wait, code := time.Duration(10+number("SLOW"))*time.Millisecond, 200
		time.Sleep(wait)
		if rand.IntN(100) < number("ERRORS") {
			code = 500
		}
		w.WriteHeader(code)
		mu.Lock()
		defer mu.Unlock()
		codes[code]++
		if wait > 300*time.Millisecond {
			slow++
		}
	})
	http.HandleFunc("GET /metrics", func(w http.ResponseWriter, _ *http.Request) {
		mu.Lock()
		defer mu.Unlock()
		for code, n := range codes {
			fmt.Fprintf(w, "shop_requests_total{code=\"%d\"} %d\n", code, n)
		}
		fmt.Fprintf(w, "shop_slow_requests_total %d\n", slow)
	})
	log.Fatal(http.ListenAndServe(":8080", nil))
}

// visit sends 50 visitors a second and writes down how many had a bad experience: an error, or half a second of waiting.
func visit(url string, seconds int) {
	type second struct {
		Good int `json:"good"`
		Bad  int `json:"bad"`
	}
	all := make([]second, seconds)
	var mu sync.Mutex
	var wait sync.WaitGroup
	client := &http.Client{Timeout: 5 * time.Second, Transport: &http.Transport{DisableKeepAlives: true}} // every visitor may reach another pod
	tick, start := time.NewTicker(20*time.Millisecond), time.Now()
	for time.Since(start) < time.Duration(seconds)*time.Second {
		at := int(time.Since(start).Seconds())
		wait.Go(func() {
			from := time.Now()
			res, err := client.Get(url)
			bad := err != nil || res.StatusCode != 200 || time.Since(from) > 500*time.Millisecond
			if err == nil {
				res.Body.Close()
			}
			mu.Lock()
			defer mu.Unlock()
			if bad {
				all[at].Bad++
			} else {
				all[at].Good++
			}
		})
		<-tick.C
	}
	wait.Wait()
	json.NewEncoder(os.Stdout).Encode(all)
}
