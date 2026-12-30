# Release guard

**Results: https://githubajaydhage.github.io/release-guard/**

Many outages start with a release. This setup gives a new version to one pod in ten first, asks Prometheus whether it is healthy, and takes it back by itself if not.

To show what that is worth, four versions of a small shop go live on a real cluster while 50 visitors a second come in: one with errors, one that is slow, one that does not start, and a good one. Each is released twice, once as a normal Kubernetes deployment and once with the guard. The page compares how many visitors noticed.

## Architecture

A new version has to prove itself on one pod in ten. Argo Rollouts asks Prometheus, and takes the version back by itself when the numbers are bad. On the page you can click through the same map, with the code behind every part: https://githubajaydhage.github.io/release-guard/#architecture

```mermaid
flowchart LR
  dev["Developer"]
  rollout["Argo Rollouts"]
  check["Check"]
  visitor["Visitors"]
  service["Service"]
  old["Old version"]
  prom["Prometheus"]
  new["New version"]
  dev --> rollout
  rollout --> check
  rollout --> old
  visitor --> service
  service --> old
  service --> new
  check --> prom
  prom --> old
  prom --> new
```

**Follow a bad release, step by step**

1. A new version goes out. One request in five will fail, but nobody knows that yet.
2. One pod gets it. The other nine stay as they are.
3. About one visitor in ten meets the new version, and one in five of those gets an error.
4. Prometheus counts the errors, only for the new version.
5. After ten seconds the check asks for the first time. More than 1% errors is too much.
6. The check failed. The new pod is removed, and an old one takes its place.
7. Everybody gets the old version again. The developer can look for the reason without hurry.

## How it works

`k8s/guarded.yaml` is all of it:

1. One pod in ten gets the new version.
2. For half a minute, Prometheus counts errors and slow answers of the new version only. One bad result is enough to go back. If there are no numbers to look at, the guard does not guess: the release waits for a person.
3. If it is healthy, half of the pods follow and the question is asked again. Then everybody gets it.
4. A version that does not start within 30 seconds is taken back too.

It uses [Argo Rollouts](https://argoproj.github.io/rollouts/) and Prometheus. `k8s/plain.yaml` is the same shop as a normal deployment, for comparison.

## Run it

```
kind create cluster
docker build -t shop:demo . && kind load docker-image shop:demo
kubectl create namespace argo-rollouts
kubectl apply -n argo-rollouts --server-side -f https://github.com/argoproj/argo-rollouts/releases/download/v1.11.0/install.yaml
kubectl apply -f k8s/prometheus.yaml
node demo.mjs
```

`main.go` is the shop and its visitors. It has no libraries besides Go's own.

## For your own service

- Replace the two questions in `AnalysisTemplate` with what matters to you: errors, waiting time, orders per minute.
- Ten pods give you steps of 10 percent. With fewer pods, or for a smaller first step, let your gateway split the traffic.
- The first step needs enough visitors to show a problem. With ten requests a minute, half a minute proves nothing.
