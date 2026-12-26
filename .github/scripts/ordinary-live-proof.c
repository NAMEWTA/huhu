/* CI feasibility only. Ordinary newly created 10k documents; this never decides product access.
 * No open of file contents, no retained root/FDS or OS answers. Both algorithms re-check every
 * visible file, its current directory root, and current pathname stat in original order. */
#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <inttypes.h>
#include <limits.h>
#include <linux/openat2.h>
#include <linux/stat.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <sys/syscall.h>
#include <time.h>
#include <unistd.h>

#ifndef SYS_openat2
#error "This optional diagnostic requires Linux headers for openat2."
#endif
#ifndef SYS_statx
#error "This optional diagnostic requires Linux headers for statx."
#endif
#define COUNT 10000
#define PASSES 3
#define HOT 3

struct stamp {
  uint64_t ino, size;
  uint32_t major, minor, nlink, mode, mask;
  int64_t csec, msec, bsec;
  uint32_t cns,mns,bns;
};
struct doc { char *path; struct stamp expected; };

static const unsigned requested = STATX_BASIC_STATS | STATX_BTIME;
static uint64_t tick(void) {
  struct timespec t;
  if (clock_gettime(CLOCK_MONOTONIC, &t)) exit(70);
  return (uint64_t)t.tv_sec * UINT64_C(1000000000) + (uint64_t)t.tv_nsec;
}
static int metadata(const char *p, struct stamp *s) {
  struct statx st;
  if (syscall(SYS_statx, AT_FDCWD, p, AT_SYMLINK_NOFOLLOW, requested, &st) < 0) return -1;
  const unsigned required=STATX_TYPE|STATX_NLINK|STATX_INO|STATX_SIZE|STATX_CTIME|STATX_MTIME|STATX_BTIME;
  if ((st.stx_mask & required)!=required || !S_ISREG(st.stx_mode) || st.stx_nlink!=1 || !st.stx_ino || !st.stx_btime.tv_sec) { errno=ENOTSUP; return -1; }
  struct stamp v={
    .ino=st.stx_ino,.size=st.stx_size,.major=st.stx_dev_major,.minor=st.stx_dev_minor,
    .nlink=st.stx_nlink,.mode=st.stx_mode,.mask=st.stx_mask,
    .csec=st.stx_ctime.tv_sec,.msec=st.stx_mtime.tv_sec,.bsec=st.stx_btime.tv_sec,
    .cns=st.stx_ctime.tv_nsec,.mns=st.stx_mtime.tv_nsec,.bns=st.stx_btime.tv_nsec
  };
  *s=v;return 0;
}
static int same(const struct stamp *a,const struct stamp *b) {
  return a->ino==b->ino && a->size==b->size && a->major==b->major && a->minor==b->minor &&
     a->nlink==b->nlink && a->mode==b->mode && a->mask==b->mask &&
     a->csec==b->csec && a->msec==b->msec && a->bsec==b->bsec &&
     a->cns==b->cns && a->mns==b->mns && a->bns==b->bns;
}
static int no_links_now(const char *p,int directory) {
  struct open_how how={.flags=(uint64_t)(O_PATH|O_CLOEXEC|(directory?O_DIRECTORY:0)),.mode=0,.resolve=RESOLVE_NO_SYMLINKS};
  int fd=(int)syscall(SYS_openat2, AT_FDCWD, p, &how, sizeof(how));
  if(fd<0)return -1;
  /* Do not reuse this descriptor for the next file or the final pathname metadata. */
  return close(fd);
}
static int visit(const char *root,const char *p,int variant,struct stamp *now) {
  if(variant) {
    if(no_links_now(p,0)||no_links_now(root,1))return -1;
    return metadata(p,now);
  }
  char file_name[PATH_MAX],root_name[PATH_MAX];
  if(!realpath(p,file_name)||!realpath(root,root_name))return -1;
  if(strcmp(p,file_name)||strcmp(root,root_name)){errno=EINVAL;return -1;}
  return metadata(file_name,now);
}
static int ordinary_scope(const char *root) {
  if(!root || root[0]!='/' || strnlen(root,PATH_MAX)>=PATH_MAX-64)return 0;
  char rp[PATH_MAX];if(!realpath(root,rp)||strcmp(rp,root))return 0;
  size_t len=strlen(root);if(len<20 || strcmp(root+len-6,"/scope"))return 0;
  char parent[PATH_MAX];memcpy(parent,root,len-6);parent[len-6]=0;
  const char *name=strrchr(parent,'/');if(!name)return 0;
  const char *prefix=".a12-physical-model-";size_t k=strlen(prefix);
  if(strncmp(name+1,prefix,k)||strlen(name+1)!=k+6)return 0;
  for(const char *s=name+1+k;*s;s++)if(!((*s>='a'&&*s<='z')||(*s>='A'&&*s<='Z')||(*s>='0'&&*s<='9')))return 0;
  return 1;
}
static int measured(struct doc *docs,const char *root,int count,int variant,uint64_t *elapsed) {
  uint64_t t0=tick();
  for(int j=0;j<PASSES;j++){
    for(int i=0;i<count;i++){
      struct stamp now;
      if(visit(root,docs[i].path,variant,&now))return -1;
      if(!same(&now,&docs[i].expected)){errno=ESTALE;return -1;}
    }
  }
  *elapsed=tick()-t0;return 0;
}
static void dispose(struct doc *docs) {
  for(int i=0;i<COUNT;i++)free(docs[i].path);
  free(docs);
}
static int report_error(const char *stage,int code) {
  /* Fixed labels and a numeric errno only, no path, identity or original bytes. */
  int e=errno;fprintf(stderr,"physical-model %s: errno=%d\n",stage,e);return code;
}
int main(int argc,char **argv) {
  if(argc!=2 || !ordinary_scope(argv[1]))return report_error("wrong-owned-fixture",64);
  const char *root=argv[1];
  if(no_links_now(root,1))return report_error("unsupported-or-unavailable-no-link-probe",77);
  struct doc *docs=calloc(COUNT,sizeof(*docs));if(!docs)return report_error("allocate",70);
  for(int i=0;i<COUNT;i++){
    int end=i<100?1:i<1000?10:i<5000?50:100;
    char name[PATH_MAX];int n=snprintf(name,sizeof(name),"%s/Scoped/g%d/doc%05d.md",root,end,i);
    if(n<=0||(size_t)n>=sizeof(name)){dispose(docs);errno=ENAMETOOLONG;return report_error("name",65);}
    docs[i].path=strdup(name);if(!docs[i].path){dispose(docs);errno=ENOMEM;return report_error("allocate-name",70);}
    struct stamp second;
    if(visit(root,docs[i].path,0,&docs[i].expected)||visit(root,docs[i].path,1,&second)){
      int err=errno;dispose(docs);errno=err;return report_error("no-unambiguous-comparison",77);
    }
    if(!same(&docs[i].expected,&second)){dispose(docs);errno=ESTALE;return report_error("preflight-metadata-not-equal",65);}
  }
  printf("{\"method\":\"native-live-ordinary-files-only-not-authorization-or-dispatch\",\"docs\":%d,\"passesPerRun\":%d,\"warmPerVariant\":1,\"hotPerVariant\":%d,\"rows\":[",COUNT,PASSES,HOT);
  int countRows=0;const int rates[]={1,10,50,100};
  for(unsigned k=0;k<sizeof(rates)/sizeof(rates[0]);k++){
    const int count=rates[k]*100;
    for(int n=0;n<=HOT;n++)for(int j=0;j<2;j++){
      /* Counterbalance order; both sides use identical existing hot kernel/filesystem state. */
      int variant=(int)((j+n+k)%2);uint64_t elapsed;
      if(measured(docs,root,count,variant,&elapsed)){
        int err=errno;dispose(docs);errno=err;return report_error("fresh-visit-or-metadata-disagreement",65);
      }
      printf("%s{\"pct\":%d,\"n\":%d,\"order\":%d,\"warm\":%s,\"variant\":\"%s\",\"fileLookups\":%d,\"rootLookups\":%d,\"metadataLookups\":%d,\"elapsedNs\":%" PRIu64 "}",countRows++?",":"",rates[k],n,j+1,n?"false":"true",variant?"kernel-no-link-now":"libc-realpath-now",PASSES*count,PASSES*count,PASSES*count,elapsed);
    }
  }
  printf("],\"preflightMatched\":%d,\"rowCount\":%d}\n",COUNT,countRows);
  dispose(docs);return 0;
}
