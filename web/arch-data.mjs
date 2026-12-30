// The parts, the steps and the setup that arch.mjs shows
export default {
 "lead": "A new version has to prove itself on one pod in ten. Argo Rollouts asks Prometheus, and takes the version back by itself when the numbers are bad.",
 "parts": {
  "dev": {
   "at": "1 1",
   "name": "Developer",
   "what": "Changes the version, as with every deployment. There is no extra step and nothing to watch."
  },
  "rollout": {
   "at": "2 1",
   "name": "Argo Rollouts",
   "what": "Takes the place of the normal deployment. It knows the steps: 10% of the pods, a check, 50%, another check, then all.",
   "code": {
    "file": "k8s/guarded.yaml",
    "line": 50,
    "lines": 7,
    "text": "steps:\n  - setWeight: 10\n  - analysis: &proof\n      templates: [{ templateName: healthy }]\n      args: [{ name: version, valueFrom: { podTemplateHashValue: Latest } }]\n  - setWeight: 50\n  - analysis: *proof"
   },
   "try": "kubectl get rollout shop -n shop --watch"
  },
  "check": {
   "at": "3 1",
   "name": "Check",
   "what": "Two questions, asked five times each: how many answers were errors, and how many were slow? One bad result is enough to go back.",
   "code": {
    "file": "k8s/guarded.yaml",
    "line": 13,
    "lines": 12,
    "text": "- name: no-errors\n  initialDelay: 10s\n  interval: 5s\n  count: 5\n  failureLimit: 0 # one bad result is enough to go back\n  successCondition: len(result) > 0 && result[0] < 0.01\n  failureCondition: len(result) > 0 && result[0] >= 0.01\n  inconclusiveLimit: 2 # no numbers is not good news: after that, the release waits for a person\n  provider:\n    prometheus:\n      address: http://prometheus.shop:9090\n      query: sum(rate(shop_requests_total{version=\"{{args.version}}\",code=\"500\"}[10s])) / sum(rate(shop_requests_total{version=\"{{args.version}}\"}[10s]))"
   },
   "try": "kubectl get analysisruns -n shop"
  },
  "visitor": {
   "at": "1 2",
   "name": "Visitors",
   "what": "50 a second in the test. Each one comes with a new connection, so any pod can be hit.",
   "code": {
    "file": "main.go",
    "line": 65,
    "lines": 1,
    "text": "tick, start := time.NewTicker(20*time.Millisecond), time.Now()"
   }
  },
  "service": {
   "at": "2 2",
   "name": "Service",
   "what": "Gives each visitor to one of the pods. With one new pod in ten, about one visitor in ten meets the new version.",
   "code": {
    "file": "k8s/guarded.yaml",
    "line": 3,
    "lines": 3,
    "text": "kind: Service\nmetadata: { name: shop, namespace: shop }\nspec: { selector: { app: shop }, ports: [{ port: 80, targetPort: 8080 }] }"
   }
  },
  "old": {
   "at": "3 2",
   "name": "Old version",
   "what": "Nine pods keep running the version everybody knows, until the new one has proved itself.",
   "try": "kubectl get pods -n shop"
  },
  "prom": {
   "at": "4 2",
   "name": "Prometheus",
   "what": "Asks every pod for its numbers every two seconds, and knows which version each pod runs.",
   "code": {
    "file": "k8s/prometheus.yaml",
    "line": 26,
    "lines": 3,
    "text": "relabel_configs:\n  - { source_labels: [__meta_kubernetes_pod_label_app], regex: shop, action: keep }\n  - { source_labels: [__meta_kubernetes_pod_label_rollouts_pod_template_hash], target_label: version }"
   },
   "try": "kubectl port-forward -n shop svc/prometheus 9090"
  },
  "new": {
   "at": "3 3",
   "name": "New version",
   "what": "One pod at first. In the test it can be told to fail, to be slow or not to start at all.",
   "code": {
    "file": "main.go",
    "line": 33,
    "lines": 3,
    "text": "if rand.IntN(100) < number(\"ERRORS\") {\n    code = 500\n}"
   }
  }
 },
 "links": [
  "dev rollout",
  "rollout check",
  "rollout old",
  "visitor service",
  "service old",
  "service new",
  "check prom",
  "prom old",
  "prom new"
 ],
 "flows": [
  {
   "name": "Follow a bad release",
   "steps": [
    {
     "path": "dev rollout",
     "say": "A new version goes out. One request in five will fail, but nobody knows that yet.",
     "run": "kubectl patch rollout shop -n shop --type=json -p '[{\"op\":\"replace\",\"path\":\"/spec/template/spec/containers/0/env\",\"value\":[{\"name\":\"VERSION\",\"value\":\"2\"},{\"name\":\"ERRORS\",\"value\":\"20\"}]}]'"
    },
    {
     "path": "rollout new",
     "say": "One pod gets it. The other nine stay as they are.",
     "code": {
      "file": "k8s/guarded.yaml",
      "line": 51,
      "lines": 1,
      "text": "- setWeight: 10"
     }
    },
    {
     "path": "visitor service new",
     "say": "About one visitor in ten meets the new version, and one in five of those gets an error."
    },
    {
     "path": "prom new",
     "say": "Prometheus counts the errors, only for the new version.",
     "code": {
      "file": "k8s/guarded.yaml",
      "line": 24,
      "lines": 1,
      "text": "query: sum(rate(shop_requests_total{version=\"{{args.version}}\",code=\"500\"}[10s])) / sum(rate(shop_requests_total{version=\"{{args.version}}\"}[10s]))"
     }
    },
    {
     "path": "check prom",
     "say": "After ten seconds the check asks for the first time. More than 1% errors is too much.",
     "code": {
      "file": "k8s/guarded.yaml",
      "line": 18,
      "lines": 3,
      "text": "successCondition: len(result) > 0 && result[0] < 0.01\nfailureCondition: len(result) > 0 && result[0] >= 0.01\ninconclusiveLimit: 2 # no numbers is not good news: after that, the release waits for a person"
     }
    },
    {
     "path": "check rollout",
     "say": "The check failed. The new pod is removed, and an old one takes its place."
    },
    {
     "path": "visitor service old",
     "say": "Everybody gets the old version again. The developer can look for the reason without hurry."
    }
   ]
  },
  {
   "name": "Follow a good release",
   "steps": [
    {
     "path": "dev rollout",
     "say": "The next version is fine.",
     "run": "kubectl patch rollout shop -n shop --type=json -p '[{\"op\":\"replace\",\"path\":\"/spec/template/spec/containers/0/env\",\"value\":[{\"name\":\"VERSION\",\"value\":\"3\"}]}]'"
    },
    {
     "path": "rollout new",
     "say": "It starts on one pod too. A good version has to prove itself like any other."
    },
    {
     "path": "check prom",
     "say": "Five good answers to both questions. If Prometheus had no numbers, the release would stop and wait for a person.",
     "code": {
      "file": "k8s/guarded.yaml",
      "line": 20,
      "lines": 1,
      "text": "inconclusiveLimit: 2 # no numbers is not good news: after that, the release waits for a person"
     }
    },
    {
     "path": "rollout new",
     "say": "Half of the pods follow, and the same questions are asked again.",
     "code": {
      "file": "k8s/guarded.yaml",
      "line": 55,
      "lines": 2,
      "text": "- setWeight: 50\n- analysis: *proof"
     }
    },
    {
     "path": "visitor service new",
     "say": "After a bit more than a minute, everybody has the new version."
    }
   ]
  }
 ],
 "setup": [
  {
   "has": "dev",
   "say": "Get the code. You need docker, kind and kubectl.",
   "run": "git clone https://github.com/githubajaydhage/release-guard\ncd release-guard"
  },
  {
   "has": "",
   "say": "Build the shop, start a cluster and put the image into it.",
   "run": "docker build -t shop:demo .\nkind create cluster --wait 90s\nkind load docker-image shop:demo"
  },
  {
   "has": "",
   "say": "Install Argo Rollouts.",
   "run": "kubectl create namespace argo-rollouts\nkubectl apply -n argo-rollouts --server-side -f https://github.com/argoproj/argo-rollouts/releases/download/v1.11.0/install.yaml"
  },
  {
   "has": "prom",
   "say": "Start Prometheus, which finds the pods of the shop by itself.",
   "run": "kubectl apply -f k8s/prometheus.yaml"
  },
  {
   "has": "rollout check service old visitor",
   "say": "Start the shop with the guard.",
   "run": "kubectl apply -f k8s/guarded.yaml\nkubectl get rollout shop -n shop --watch"
  },
  {
   "has": "visitor service",
   "say": "Send visitors for two minutes, in a second terminal. Without visitors there are no numbers to judge.",
   "run": "kubectl run visitors -n shop --rm -i --restart=Never --image=docker.io/library/shop:demo --image-pull-policy=Never -- visit http://shop/ 120"
  },
  {
   "has": "new",
   "say": "Release something bad while they are coming in, and watch the guard take it back.",
   "run": "kubectl patch rollout shop -n shop --type=json -p '[{\"op\":\"replace\",\"path\":\"/spec/template/spec/containers/0/env\",\"value\":[{\"name\":\"VERSION\",\"value\":\"2\"},{\"name\":\"ERRORS\",\"value\":\"20\"}]}]'\nkubectl get rollout shop -n shop --watch"
  }
 ],
 "real": [
  "Share by requests and not by pods. With a gateway, Argo Rollouts can give 1% of the visitors to the new version, whatever the number of pods.",
  "Check what your business feels as well, such as finished orders, and not only errors.",
  "Changes to a database do not go back by themselves. Make them work with the old and the new version."
 ],
 "repo": "release-guard",
 "commit": "304f5fc65f18"
};
